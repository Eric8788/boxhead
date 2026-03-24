import * as THREE from 'three';

export class ZombieManager {
    constructor(scene) {
        this.scene = scene;
        this.zombies = [];
        this.maxZombies = 50;

        // Wave system properties
        this.wave = 1;
        this.zombiesToSpawn = 0;
        this.waveTimer = 5.0; // Initial start delay
        this.isWaveActive = false;
        this.isCountingDown = false;
        this.countdownTimer = 0;
        this.spawnTimer = 0;

        this.zombieGeo = new THREE.BoxGeometry(1.2, 1.2, 1.2);
        
        // 0: Normal, 1: Tank, 2: Ranged
        this.mats = [
            new THREE.MeshStandardMaterial({ color: 0x55aa55 }), // 普通绿
            new THREE.MeshStandardMaterial({ color: 0x2b5e2b }), // 深绿 (Tank)
            new THREE.MeshStandardMaterial({ color: 0xaa55aa })  // 紫绿 (法师/远程)
        ];
    }

    checkCollision(x, z, r, world) {
        for (let i = 0; i < world.blocks.length; i++) {
            const bx = world.blocks[i].mesh.position.x;
            const bz = world.blocks[i].mesh.position.z;
            if (Math.abs(bx - x) < 1.0 + r && Math.abs(bz - z) < 1.0 + r) {
                return true;
            }
        }
        for (let i = 0; i < world.barrels.length; i++) {
            if (world.barrels[i].isExploded) continue;
            const bx = world.barrels[i].mesh.position.x;
            const bz = world.barrels[i].mesh.position.z;
            if (Math.abs(bx - x) < 0.8 + r && Math.abs(bz - z) < 0.8 + r) return true;
        }
        return false;
    }

    startCountdown() {
        this.isCountingDown = true;
        this.countdownTimer = 3.0; // 3 sec countdown
        const waveEl = document.getElementById('wave-display');
        if (waveEl) waveEl.textContent = `即将开始: ${this.countdownTimer}`;
    }

    startWave() {
        this.isWaveActive = true;
        this.isCountingDown = false;
        this.zombiesToSpawn = 10 + (this.wave * 8); // 提升数量以加快割草节奏
        this.spawnTimer = 0;
        
        if (this.wave % 3 === 0) {
            this.hasBoss = true;
        } else {
            this.hasBoss = false;
        }
        
        const waveEl = document.getElementById('wave-display');
        if (waveEl) waveEl.textContent = `WAVE ${this.wave} ${this.hasBoss ? '⚠️ 领主降临！' : ''}`;
        
        // play an alert sound
    }

    update(dt, alivePlayers, itemManager, isPaused, projectileSystem, world, audioManager) {
        if (isPaused || alivePlayers.length === 0) return;
        this.alivePlayers = alivePlayers;

        // 倒计时逻辑
        if (this.isCountingDown) {
            this.countdownTimer -= dt;
            const waveEl = document.getElementById('wave-display');
            if (waveEl) waveEl.textContent = `WAVE ${this.wave} 即将开始: ${Math.ceil(this.countdownTimer)}`;
            if (audioManager && Math.floor(this.countdownTimer) !== Math.floor(this.countdownTimer + dt)) {
                audioManager.playTone(800, "sine", 0.1, 0);
            }
            if (this.countdownTimer <= 0) {
                this.startWave();
            }
            return;
        }

        // 波次循环引擎
        if (!this.isWaveActive) {
            // Wait state, do not spam text content if already "WAVE CLEAR!"
            const waveEl = document.getElementById('wave-display');
            if (waveEl && waveEl.textContent.indexOf('WAVE CLEAR') === -1) {
                waveEl.textContent = `铺设防御阵地 | 准备好后按 [Y] 开始 WAVE ${this.wave}`;
            }
        } else {
            this.spawnTimer += dt;
            const currentSpawnRate = Math.max(0.15, 0.8 - (this.wave * 0.05)); // 加快出怪频率
            
            if (this.spawnTimer > currentSpawnRate && this.zombiesToSpawn > 0 && this.zombies.length < this.maxZombies) {
                if (this.zombiesToSpawn === 1 && this.hasBoss) {
                    this.spawnBoss(world);
                } else {
                    this.spawn(world);
                }
                this.zombiesToSpawn--;
                this.spawnTimer = 0;
            }
            
            // 判定波次结束标志
            if (this.zombiesToSpawn <= 0 && this.zombies.length === 0) {
                this.isWaveActive = false;
                this.wave++;
                const waveEl = document.getElementById('wave-display');
                if (waveEl) waveEl.textContent = `WAVE CLEAR! 准备好后按 [Y] 继续`;
                if (audioManager) audioManager.playTone(600, "square", 0.4, 0);
            }
        }

        for (let i = this.zombies.length - 1; i >= 0; i--) {
            const z = this.zombies[i];
            
            // Boss 弹幕机制
            if (z.type === 3) {
                if (!z.actionTimer) z.actionTimer = 0;
                z.actionTimer += dt;
                // 打底 3 秒，层越高越频繁
                const fireDelay = Math.max(1.0, 3.5 - (this.wave * 0.15));
                if (z.actionTimer > fireDelay) {
                    z.actionTimer = 0;
                    if (audioManager) audioManager.playTone(300, "square", 0.5, 0); 
                    for (let a = 0; a < 8; a++) {
                        const rad = (Math.PI / 4) * a;
                        const dir = new THREE.Vector3(Math.cos(rad), 0, Math.sin(rad));
                        const pos = z.mesh.position.clone();
                        pos.y += 1.0;
                        projectileSystem.spawnBullet(pos, dir, 0xff00ff, 'enemy');
                    }
                }
            }

            // Target the nearest alive player
            let targetPlayer = alivePlayers[0];
            let minDist = z.mesh.position.distanceTo(targetPlayer.meshGroup.position);
            if (alivePlayers.length > 1) {
                const dist2 = z.mesh.position.distanceTo(alivePlayers[1].meshGroup.position);
                if (dist2 < minDist) {
                    minDist = dist2;
                    targetPlayer = alivePlayers[1];
                }
            }

            const playerPos = targetPlayer.meshGroup.position;
            const dx = playerPos.x - z.mesh.position.x;
            const dz = playerPos.z - z.mesh.position.z;
            const dist = minDist;
            
            z.mesh.lookAt(playerPos.x, z.mesh.position.y, playerPos.z);
            
            if (z.type === 2) { 
                if (dist < 15) {
                    z.actionTimer += dt;
                    if (z.actionTimer > 2.0) { 
                        let dir = new THREE.Vector3(dx/dist, 0, dz/dist);
                        let pos = z.mesh.position.clone();
                        pos.y += 0.5;
                        projectileSystem.spawnBullet(pos, dir, 0xaa55aa, 'enemy');
                        z.actionTimer = 0;
                    }
                    continue; 
                }
            }

            const hitDist = z.type === 3 ? 4.5 : (z.type === 1 ? 2.0 : (z.type === 4 ? 0.8 : 1.3)); 
            if (dist < hitDist) {
                // 近身战被抓，触发半秒无敌帧时的满额瞬间扣血 + 僵直击退
                let dmg = 10;
                if (z.type === 1) dmg = 25;
                if (z.type === 3) dmg = 80; // 领主巨额伤害
                if (z.type === 4) dmg = 5; // 小鬼伤害低
                targetPlayer.takeDamage(dmg, (dx/dist)*2.5, (dz/dist)*2.5);
            } else {
                const moveDist = z.speed * dt;
                const nextX = z.mesh.position.x + (dx / dist) * moveDist;
                const nextZ = z.mesh.position.z + (dz / dist) * moveDist;
                const r = z.type === 3 ? 2.0 : (z.type === 1 ? 1.0 : (z.type === 4 ? 0.3 : 0.6)); // 体积判定

                if (!this.checkCollision(nextX, z.mesh.position.z, r, world)) {
                    z.mesh.position.x = nextX;
                }
                if (!this.checkCollision(z.mesh.position.x, nextZ, r, world)) {
                    z.mesh.position.z = nextZ;
                }
            }
        }
    }

    spawn(world) {
        let x = 0, z = 0;
        let p = 0;
        // 尝试刷在非墙位置
        do {
            const side = Math.floor(Math.random() * 4);
            const extent = 48;
            if (side === 0) { x = -extent; z = (Math.random() - 0.5) * extent * 2; }
            if (side === 1) { x = extent; z = (Math.random() - 0.5) * extent * 2; }
            if (side === 2) { z = -extent; x = (Math.random() - 0.5) * extent * 2; }
            if (side === 3) { z = extent; x = (Math.random() - 0.5) * extent * 2; }
            p++;
        } while (this.checkCollision(x, z, 1.0, world) && p < 10);

        const r = Math.random();
        let type = 0; 
        
        let tankProb = Math.min(0.25, this.wave * 0.02);
        let shooterProb = Math.min(0.20, this.wave * 0.015);
        let impProb = Math.min(0.30, this.wave * 0.03);
        
        if (r < tankProb) type = 1; 
        else if (r < tankProb + shooterProb) type = 2; 
        else if (r < tankProb + shooterProb + impProb) type = 4; // 植入小鬼

        // 依据血量赋予丧尸渐变渲染色
        let color = new THREE.Color(0x55aa55);
        
        // 增加动态抗伤，随波次变硬，但保留上限
        let hp = 50 + Math.min(150, this.wave * 15);
        let speed = 4.0;
        let scale = 1.0;
        
        if (type === 1) { // 坦克
            color.setHex(0x8b0000);
            hp = 350 + Math.min(400, this.wave * 30); 
            speed = 2.5; scale = 1.6;
        } else if (type === 2) { // 射手
            color.setHex(0xaa55aa);
            hp = 80 + Math.min(100, this.wave * 10); 
            speed = 3.0; scale = 1.0;
        } else if (type === 4) { // 小鬼
            color.setHex(0xaaaa55); 
            hp = 20 + Math.min(60, this.wave * 5); 
            speed = 9.0; scale = 0.5;
        } else {
            // 普通怪随波次变得越来越红
            let ratio = Math.min(1.0, this.wave / 15.0);
            color.lerp(new THREE.Color(0xaa3333), ratio);
        }
        
        const mat = new THREE.MeshStandardMaterial({ color: color });
        const mesh = new THREE.Mesh(this.zombieGeo, mat);
        mesh.castShadow = true;
        
        mesh.scale.set(scale, scale, scale);

        mesh.position.set(x, 0.6 * scale, z);
        this.scene.add(mesh);
        this.zombies.push({ mesh, type, hp, speed, scale, actionTimer: 0 });
    }

    spawnBoss(world) {
        let x = 0, z = 0, p = 0;
        do {
            const side = Math.floor(Math.random() * 4);
            const extent = 48;
            if (side === 0) { x = -extent; z = (Math.random() - 0.5) * extent * 2; }
            if (side === 1) { x = extent; z = (Math.random() - 0.5) * extent * 2; }
            if (side === 2) { z = -extent; x = (Math.random() - 0.5) * extent * 2; }
            if (side === 3) { z = extent; x = (Math.random() - 0.5) * extent * 2; }
            p++;
        } while (this.checkCollision(x, z, 2.0, world) && p < 15);

        const type = 3; // Boss
        const mat = new THREE.MeshStandardMaterial({ color: 0x440044 });
        const mesh = new THREE.Mesh(this.zombieGeo, mat);
        mesh.castShadow = true;
        
        let bossFactor = Math.floor(this.wave / 3);
        let hp = 1000 + (bossFactor * 800);
        let speed = 2.5 + (bossFactor * 0.1);
        let scale = 3.5 + (bossFactor * 0.4); // 更巨无霸的身躯并随波次变大
        
        mesh.scale.set(scale, scale, scale);
        mesh.position.set(x, 0.6 * scale, z);
        this.scene.add(mesh);
        this.zombies.push({ mesh, type, hp, hpMax: hp, speed, scale, actionTimer: 0 });
    }

    killZombie(index, itemManager) {
        const z = this.zombies[index];
        this.scene.remove(z.mesh);
        this.createBlood(z.mesh.position, z.scale);
        
        if (z.type === 3) { // 领主掉落核心
            const drops = ['僚机核心', '环卫僚机核心', '医疗僚机核心']; // 保证只掉僚机类神器
            drops.sort(() => Math.random() - 0.5);
            let dropCount = (this.alivePlayers && this.alivePlayers.length === 2) ? 2 : 1;
            
            for(let i=0; i<dropCount; i++) {
                const dx = (i === 0) ? -1 : 1;
                itemManager.dropSpecificItem(z.mesh.position.clone().add(new THREE.Vector3(dx * 1.5, 0, 0)), drops[i]);
            }
        } else {
            itemManager.dropItem(z.mesh.position);
            if (z.type === 1) {
                const p2 = z.mesh.position.clone();
                p2.x += 1.5;
                itemManager.dropItem(p2);
            }
        }

        this.zombies.splice(index, 1);
        
        const scoreEl = document.getElementById('score');
        if (scoreEl) {
            const pts = z.type === 3 ? 100 : (z.type === 1 ? 5 : (z.type === 2 ? 3 : (z.type === 4 ? 2 : 1)));
            scoreEl.textContent = parseInt(scoreEl.textContent) + pts;
        }
    }

    createBlood(pos, scale) {
        const particleGeo = new THREE.BoxGeometry(0.4*scale, 0.1, 0.4*scale);
        const particleMat = new THREE.MeshStandardMaterial({ color: 0xcc0000 });
        for (let i = 0; i < 4*scale; i++) {
            const drop = new THREE.Mesh(particleGeo, particleMat);
            drop.position.copy(pos);
            drop.position.x += (Math.random() - 0.5) * 1.5 * scale;
            drop.position.z += (Math.random() - 0.5) * 1.5 * scale;
            drop.position.y = 0.05; 
            drop.rotation.y = Math.random() * Math.PI;
            this.scene.add(drop);
            setTimeout(() => this.scene.remove(drop), 8000);
        }
    }
}
