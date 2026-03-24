export class AudioManager {
    constructor() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContext();
        this.bgmPlaying = false;
    }

    startBGM() {
        if (this.bgmPlaying) return;
        this.bgmPlaying = true;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        
        const lead = this.ctx.createOscillator();
        const bass = this.ctx.createOscillator();
        lead.type = "square";
        bass.type = "sawtooth";
        
        const leadGain = this.ctx.createGain();
        const bassGain = this.ctx.createGain();
        
        lead.connect(leadGain);
        bass.connect(bassGain);
        
        leadGain.connect(this.ctx.destination);
        bassGain.connect(this.ctx.destination);
        
        leadGain.gain.value = 0;
        bassGain.gain.value = 0.05;

        // More fun 8-bit style track with drums
        const leadSeq = [440, 0, 523.25, 0, 659.25, 659.25, 0, 523.25, 880, 0, 783.99, 0, 659.25, 523.25, 587.33, 0];
        const bassSeq = [220, 220, 261.63, 261.63, 329.63, 329.63, 261.63, 261.63, 174.61, 174.61, 196.00, 196.00, 220, 220, 220, 220];
        const drumSeq = [1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1]; // Kick/Snare pattern
        let step = 0;
        
        this.bgmOsc = setInterval(() => {
            if (this.ctx.state !== 'running') return;
            const t = this.ctx.currentTime;
            
            if (drumSeq[step] === 1) {
                this.playNoise(0.05, 0.4); 
            }

            const lFreq = leadSeq[step];
            const bFreq = bassSeq[step];
            
            if (lFreq > 0) {
                lead.frequency.setValueAtTime(lFreq, t);
                leadGain.gain.setValueAtTime(0.06, t);
                leadGain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
            }
            bass.frequency.setValueAtTime(bFreq, t);
            
            step = (step + 1) % 16;
        }, 150);
        
        lead.start();
        bass.start();
    }

    playLaser() {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc2.type = 'square';
        
        osc.frequency.setValueAtTime(2000, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.3);
        
        osc2.frequency.setValueAtTime(4000, this.ctx.currentTime);
        osc2.frequency.exponentialRampToValueAtTime(50, this.ctx.currentTime + 0.3);

        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);
        
        osc.connect(gain);
        osc2.connect(gain);
        gain.connect(this.masterGain ? this.masterGain : this.ctx.destination);
        
        osc.start(); osc2.start();
        osc.stop(this.ctx.currentTime + 0.3); osc2.stop(this.ctx.currentTime + 0.3);
    }

    startRocketRoar() {
        if (!this.ctx) return;
        if (!this.rocketOsc) {
            this.rocketOsc = this.ctx.createOscillator();
            this.rocketOsc.type = "sawtooth";
            this.rocketGain = this.ctx.createGain();
            this.rocketOsc.connect(this.rocketGain);
            this.rocketGain.connect(this.ctx.destination);
            this.rocketGain.gain.value = 0.08;
            this.rocketOsc.frequency.value = 80;
            this.rocketOsc.start();
        }
    }

    stopRocketRoar() {
        if (this.rocketOsc) {
            this.rocketOsc.stop();
            this.rocketOsc.disconnect();
            if (this.rocketGain) this.rocketGain.disconnect();
            this.rocketOsc = null;
        }
    }

    playShoot(type) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        if (type === '火箭筒') {
            this.playNoise(0.5, 0.4); 
            this.playTone(80, "sawtooth", 0.4, -40);
        } else if (type === '霰弹枪') {
            this.playNoise(0.3, 0.2); 
            this.playTone(150, "square", 0.2, -80);
        } else if (type === '手枪') {
            this.playTone(600, "square", 0.08, -300);
        } else {
            // 双持冲锋枪
            this.playTone(800, "square", 0.05, -400); 
        }
    }

    playExplosion() {
        this.playNoise(0.8, 0.8);
        this.playTone(60, "sawtooth", 0.8, -40);
    }

    playHit() {
        this.playTone(180, "sawtooth", 0.15, -80);
    }

    playZombieHit() {
        this.playTone(200, "sawtooth", 0.1, -100);
    }

    playPickup() {
        this.playTone(900, "sine", 0.2, 300); 
    }

    playTone(freq, type, duration, slide) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        if (slide) osc.frequency.linearRampToValueAtTime(freq + slide, this.ctx.currentTime + duration);
        gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    playNoise(duration, volume) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const bufferSize = this.ctx.sampleRate * duration;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        
        const noiseSource = this.ctx.createBufferSource();
        noiseSource.buffer = buffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 800;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(volume || 0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
        
        noiseSource.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        noiseSource.start();
    }
}
