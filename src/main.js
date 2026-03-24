import { World } from './World.js';
import { Player } from './Player.js';
import { ZombieManager } from './ZombieManager.js';
import { ProjectileSystem } from './ProjectileSystem.js';
import { ItemManager } from './ItemManager.js';
import { AudioManager } from './AudioManager.js';
import * as THREE from 'three';

class Game {
    constructor() {
        this.audioManager = new AudioManager();
        this.world = new World();
        this.projectileSystem = new ProjectileSystem(this.world.scene);
        this.itemManager = new ItemManager(this.world.scene, (msg, color) => {
            this.showToast(msg, color);
            this.audioManager.playPickup();
        });
        
        // Game state enums: START, PLAYING, GAMEOVER
        this.gameState = 'START';
        window.gamePaused = false;
        
        this.camTargetCenter = new THREE.Vector3(0, 0, 0);

        this.players = [];
        this.zombieManager = new ZombieManager(this.world.scene);
        this.lastTime = performance.now();
        this.gameSpeed = 1.0;
        this.animate = this.animate.bind(this);
        
        window.addEventListener('keydown', (e) => {
            if (this.audioManager.ctx.state === 'suspended') {
                this.audioManager.ctx.resume();
            }
            this.audioManager.startBGM();

            if (this.gameState === 'START') {
                if (e.key === '1') this.startGame(1);
                if (e.key === '2') this.startGame(2);
                return;
            }

            if (window.gamePaused) {
                this.togglePause(); 
                return; 
            }

            const k = e.key.toLowerCase();
            if (k === 'escape') {
                this.togglePause();
            }
            if (k === 'h') {
                document.getElementById('p1-help')?.classList.toggle('hidden');
                document.getElementById('p2-help')?.classList.toggle('hidden');
            }
            if (k === 'y') {
                if (!this.zombieManager.isWaveActive && this.zombieManager.zombies.length === 0 && !this.zombieManager.isCountingDown) {
                    this.zombieManager.startCountdown();
                }
            }
            if (k === 'x') {
                this.gameSpeed = this.gameSpeed === 1.0 ? 2.0 : 1.0;
            }
        });

        // Add start screen hint overlay if manually injected, though it is in index.html now
        requestAnimationFrame(this.animate);
    }

    startGame(numPlayers) {
        this.gameState = 'PLAYING';
        document.getElementById('start-screen').style.display = 'none';
        
        const scoreUI = document.getElementById('score-display');
        if (scoreUI) scoreUI.style.display = 'block';

        this.players = [new Player(this.world, 1, this.audioManager)];
        if (numPlayers === 2) {
            this.players.push(new Player(this.world, 2, this.audioManager));
            document.getElementById('p2-stats').style.display = 'block';
            document.getElementById('p2-help').style.display = 'block';
        }
        this.lastTime = performance.now();
    }

    showToast(msg, color) {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const el = document.createElement('div');
        el.textContent = msg;
        el.style.color = color;
        el.style.fontSize = '24px';
        el.style.fontWeight = 'bold';
        el.style.textShadow = '2px 2px 2px #000';
        el.style.transition = 'opacity 2s, transform 2s';
        
        container.appendChild(el);
        
        void el.offsetWidth;
        el.style.transform = 'translateY(-50px)';
        el.style.opacity = '0';
        
        setTimeout(() => el.remove(), 2000);
    }

    togglePause() {
        const allDead = this.players.every(p => p.isDead);
        if (allDead) return;
        window.gamePaused = !window.gamePaused;
        const screen = document.getElementById('pause-screen');
        if (screen) {
            screen.style.display = window.gamePaused ? 'block' : 'none';
        }
    }

    animate(time) {
        requestAnimationFrame(this.animate);
        
        if (this.gameState !== 'PLAYING') {
            this.world.render(); // Ensure empty world is still drawn during start screen!
            return;
        }

        const rawDt = (time - this.lastTime) / 1000;
        const dt = rawDt * this.gameSpeed;
        this.lastTime = time;
        const fixedDt = Math.min(dt, 0.1);

        const alivePlayers = this.players.filter(p => !p.isDead);
        
        if (alivePlayers.length === 0 && this.players.length > 0) {
            document.getElementById('game-over').style.display = 'block';
        }

        // Must update all players so dead players' respawn timer ticks
        for (const p of this.players) {
            p.update(fixedDt, this.projectileSystem, window.gamePaused, this.zombieManager, alivePlayers);
        }
        
        this.projectileSystem.update(fixedDt, this.zombieManager, this.itemManager, window.gamePaused, this.world, alivePlayers, this.audioManager);
        this.zombieManager.update(fixedDt, alivePlayers, this.itemManager, window.gamePaused, this.projectileSystem, this.world, this.audioManager);
        
        if (!window.gamePaused) {
            this.itemManager.update(fixedDt, alivePlayers);
            
            // Camera tracking midpoint
            if (alivePlayers.length > 0) {
                const center = new THREE.Vector3();
                alivePlayers.forEach(p => center.add(p.meshGroup.position));
                center.divideScalar(alivePlayers.length);
                
                let camDist = 25; // This line is kept but its value is overridden for 2 players
                if (alivePlayers.length === 2) {
                    const dist = Math.max(0, Math.abs(alivePlayers[1].meshGroup.position.x - alivePlayers[0].meshGroup.position.x)) + 
                         Math.max(0, Math.abs(alivePlayers[1].meshGroup.position.z - alivePlayers[0].meshGroup.position.z));
            
                    // 镜头防抖：增加一个中心阻尼追踪器
                    this.camTargetCenter.lerp(new THREE.Vector3(center.x, 0, center.z), 0.05);

                    const targetCameraPos = new THREE.Vector3();
                    targetCameraPos.set(this.camTargetCenter.x, Math.max(18, dist * 0.7), this.camTargetCenter.z + Math.max(14, dist * 0.45));
                    
                    this.world.camera.position.lerp(targetCameraPos, 0.05);
                    this.world.camera.lookAt(this.camTargetCenter.x, 0, this.camTargetCenter.z);
                } else { // For 1 player or more than 2 players (if logic for >2 is desired)
                    // Original camera logic for single player or default
                    const targetCamPos = new THREE.Vector3(center.x, center.y + camDist, center.z + camDist * 0.6);
                    this.world.camera.position.lerp(targetCamPos, 0.1);
                    this.world.camera.lookAt(center);
                }
            } else {
                document.getElementById('game-over').style.display = 'block';
            }
        }

        this.world.render();
    }
}

window.game = new Game();
