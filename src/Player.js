import * as THREE from 'three';

export class Player {
    constructor(world, id, audioManager) {
        this.id = id; // 1 or 2
        this.world = world;
        this.scene = world.scene;
        this.audioManager = audioManager;
        this.invulnerableTimer = 0;
        this.inventory = { wall: 10, barrel: 5, mine: 3 };
        this.hasDrone = false;

        this.speed = 12; 
        this.lastShootTime = 0;
        this.health = 100;
        this.isDead = false;
        this.respawnTimer = 0;
        this.armor = 0;
        this.hasOrbitDrone = false;
        this.orbitAngle = 0;
        this.hasHealDrone = false;
        this.healTimer = 0;

        this.weapons = [
            { name: '手枪', cooldown: 0.25, ammo: Infinity, spread: 0.02, count: 1, color: '#ffffff' },
            { name: '霰弹枪', cooldown: 0.8, ammo: 15, spread: 0.6, count: 7, color: '#ff3300', shotgun: true },
            { name: '双枪', cooldown: 0.08, ammo: 100, spread: 0.1, count: 1, color: '#33ccff', dual: true },
            { name: '火箭筒', cooldown: 1.5, ammo: 5, spread: 0, count: 1, color: '#ffaa00', rocket: true },
            { name: '激光枪', cooldown: 0.4, ammo: 40, spread: 0, count: 1, color: '#ffff00', laser: true } // 现在是黄光长蓄力射线
        ];
        this.currentWeaponIndex = 0;

        // 双人按键映射
        if (id === 1) {
            this.keysMap = { up: 'w', down: 's', left: 'a', right: 'd', shoot: ' ', prev: 'q', next: 'e', b1: '1', b2: '2', b3: '3' };
            this.baseColor = 0xffcccc; // P1偏红
        } else {
            this.keysMap = { up: 'arrowup', down: 'arrowdown', left: 'arrowleft', right: 'arrowright', shoot: 'enter', shootAlt: 'return', shootAlt2: '/', prev: 'o', next: 'p', b1: 'k', b2: 'l', b3: ';' };
            this.baseColor = 0xccccff; // P2偏蓝
        }

        this.keys = { up: false, down: false, left: false, right: false, shoot: false };
        this.lookDir = new THREE.Vector3(0, 0, 1);
        
        this.meshGroup = new THREE.Group();
        this.meshGroup.position.set(id === 1 ? -4 : 4, 0.6, 0); 
        
        const bodyGeo = new THREE.BoxGeometry(1.2, 1.2, 1.2);
        const bodyMat = new THREE.MeshStandardMaterial({ color: this.baseColor });
        this.bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
        this.bodyMesh.castShadow = true;
        this.meshGroup.add(this.bodyMesh);

        const gunMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
        this.gunMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 1.5), gunMat);
        this.gunMesh.castShadow = true;
        this.meshGroup.add(this.gunMesh);

        this.leftGunMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 1.5), gunMat);
        this.leftGunMesh.castShadow = true;
        this.meshGroup.add(this.leftGunMesh);
        this.leftFireNext = false;

        // 浮游炮僚机
        this.droneTimer = 0;
        this.droneMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshStandardMaterial({color: 0x00ffff, emissive: 0x0033aa}));
        this.droneMesh.position.set(1.5, 2.0, 0); 
        this.droneMesh.visible = false;
        this.meshGroup.add(this.droneMesh);

        // 环卫僚机 (回旋镖)
        this.orbitDroneMesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.8), new THREE.MeshStandardMaterial({color: 0xff00ff, emissive: 0xaa00aa}));
        this.orbitDroneMesh.visible = false;
        this.meshGroup.add(this.orbitDroneMesh);

        // 医疗圣光僚机
        this.healDroneMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), new THREE.MeshStandardMaterial({color: 0x00ff00, emissive: 0x00ff00}));
        this.healDroneMesh.visible = false;
        this.meshGroup.add(this.healDroneMesh);

        this.scene.add(this.meshGroup);

        this.initEvents();
        this.switchWeapon(0); 
        setTimeout(() => this.updateUI(), 100);
    }

    initEvents() {
        window.addEventListener('keydown', e => {
            const k = e.key.toLowerCase();
            const preventKeys = [' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
            if (preventKeys.includes(k)) e.preventDefault();

            if (k === this.keysMap.up) this.keys.up = true;
            if (k === this.keysMap.down) this.keys.down = true;
            if (k === this.keysMap.left) this.keys.left = true;
            if (k === this.keysMap.right) this.keys.right = true;
            if (k === this.keysMap.shoot || k === this.keysMap.shootAlt || k === this.keysMap.shootAlt2) this.keys.shoot = true;
            
            if (window.gamePaused) return;
            if (this.isDead) {
                if (this.waitingForRespawn && (k === this.keysMap.shoot || k === this.keysMap.shootAlt || k === this.keysMap.shootAlt2)) {
                    this.waitingForRespawn = false;
                }
                return;
            }

            if (k === this.keysMap.prev) this.cycleWeapon(-1);
            if (k === this.keysMap.next) this.cycleWeapon(1);
            
            // 面前建造（消耗库存）
            if (k === this.keysMap.b1 && this.inventory.wall > 0) { this.world.addBlock(Math.round(this.meshGroup.position.x + this.lookDir.x * 2.5), Math.round(this.meshGroup.position.z + this.lookDir.z * 2.5)); this.inventory.wall--; this.updateUI(); }
            if (k === this.keysMap.b2 && this.inventory.barrel > 0) { this.world.addBarrel(Math.round(this.meshGroup.position.x + this.lookDir.x * 2.5), Math.round(this.meshGroup.position.z + this.lookDir.z * 2.5)); this.inventory.barrel--; this.updateUI(); }
            if (k === this.keysMap.b3 && this.inventory.mine > 0) { this.world.addMine(Math.round(this.meshGroup.position.x + this.lookDir.x * 1.5), Math.round(this.meshGroup.position.z + this.lookDir.z * 1.5)); this.inventory.mine--; this.updateUI(); }
        }, { passive: false });

        window.addEventListener('keyup', e => {
            const k = e.key.toLowerCase();
            if (k === this.keysMap.up) this.keys.up = false;
            if (k === this.keysMap.down) this.keys.down = false;
            if (k === this.keysMap.left) this.keys.left = false;
            if (k === this.keysMap.right) this.keys.right = false;
            if (k === this.keysMap.shoot || k === this.keysMap.shootAlt || k === this.keysMap.shootAlt2) this.keys.shoot = false;
        });
    }

    cycleWeapon(dir) {
        let failsafe = 0;
        let p = this.currentWeaponIndex;
        while(failsafe < 4) {
            p += dir;
            if (p < 0) p = this.weapons.length - 1;
            if (p >= this.weapons.length) p = 0;
            if (this.weapons[p].ammo > 0) {
                this.switchWeapon(p);
                return;
            }
            failsafe++;
        }
    }

    switchWeapon(index) {
        if (index >= 0 && index < this.weapons.length && this.weapons[index].ammo > 0) {
            this.currentWeaponIndex = index;
            const wp = this.weapons[index];
            this.gunMesh.position.set(0.6, 0, 0.8);
            
            if (wp.name === '手枪') {
                this.gunMesh.scale.set(1, 1, 0.6); 
                this.gunMesh.material.color.setHex(0x333333);
                this.leftGunMesh.visible = false;
            } else if (wp.name === '霰弹枪') {
                this.gunMesh.scale.set(1.5, 1.2, 1.5); 
                this.gunMesh.material.color.setHex(0x8b4513); 
                this.leftGunMesh.visible = false;
            } else if (wp.dual) {
                this.gunMesh.scale.set(1, 1, 0.8);
                this.gunMesh.material.color.setHex(0x33cccc);
                this.leftGunMesh.scale.set(1, 1, 0.8);
                this.leftGunMesh.position.set(-0.6, 0, 0.8);
                this.leftGunMesh.material.color.setHex(0x33cccc);
                this.leftGunMesh.visible = true;
            } else if (wp.rocket) {
                this.gunMesh.scale.set(2.5, 2.5, 2.5); 
                this.gunMesh.position.set(0.7, 0.5, 0.5); 
                this.gunMesh.material.color.setHex(0x228b22);
                this.leftGunMesh.visible = false;
            } else if (wp.laser) {
                this.gunMesh.scale.set(1.0, 3.5, 2.0); 
                this.gunMesh.position.set(0.6, 0.4, 0.6); 
                this.gunMesh.material.color.setHex(0xffff00);
                this.leftGunMesh.visible = false;
            }
            this.updateUI();
        }
    }

    updateUI() {
        if (this.health <= 0 && !this.isDead) {
            this.isDead = true;
            this.waitingForRespawn = true;
            this.respawnTimer = 5.0;
            this.meshGroup.visible = false;
        }

        const pre = `p${this.id}-`;
        const hpEl = document.getElementById(pre + 'health');
        if (hpEl) {
            hpEl.innerHTML = '';
            const fullHearts = Math.floor(Math.max(0, this.health) / 10);
            const hasHalf = (Math.max(0, this.health) % 10) >= 5;
            const emptyHearts = 10 - fullHearts - (hasHalf ? 1 : 0);
            
            const color = this.id === 1 ? '#ff3333' : '#3333ff';
            for (let i = 0; i < fullHearts; i++) hpEl.innerHTML += `<span style="color:${color}">♥</span>`;
            if (hasHalf) hpEl.innerHTML += `<span style="background: linear-gradient(90deg, ${color} 50%, #555 50%); -webkit-background-clip: text; color: transparent;">♥</span>`;
            for (let i = 0; i < emptyHearts; i++) hpEl.innerHTML += '<span style="color:#555555">♥</span>';
            
            if (this.armor > 0) {
                hpEl.innerHTML += ` <span style="color:#cccccc;">` + '⛨'.repeat(Math.ceil(this.armor / 10)) + `</span>`;
            }
        }
        
        const wp = this.weapons[this.currentWeaponIndex];
        const wName = document.getElementById(pre + 'weapon');
        const wAmmo = document.getElementById(pre + 'ammo');
        if (wName && wAmmo) {
            wName.textContent = wp.name;
            wName.style.color = wp.color;
            wAmmo.textContent = wp.ammo === Infinity ? '无限' : wp.ammo;
        }

        const invEl = document.getElementById(pre + 'inv');
        if (invEl) {
            invEl.textContent = `墙:${this.inventory.wall} 桶:${this.inventory.barrel} 雷:${this.inventory.mine}`;
        }
    }

    takeDamage(amount, pushX = 0, pushZ = 0) {
        if (this.isDead || window.gamePaused || this.invulnerableTimer > 0) return;
        this.invulnerableTimer = 0.5; // 我的世界风格：受到伤害后半秒内无敌
        
        if (this.audioManager) this.audioManager.playHit();

        if (this.armor > 0) {
            this.armor -= amount;
            if (this.armor < 0) {
                this.health += this.armor;
                this.armor = 0;
            }
        } else {
            this.health -= amount;
        }

        if (this.health <= 0) {
            this.health = 0;
            this.isDead = true;
            this.waitingForRespawn = true; // 按键后才开始读条
            this.meshGroup.visible = false;
            this.respawnTimer = 5.0; // 5秒复活机制
            if (this.audioManager) this.audioManager.playTone(200, "sawtooth", 0.5, 0); 
        } else {
            const prevColor = this.baseColor;
            this.bodyMesh.material.color.setHex(0xff0000);
            setTimeout(() => {
                if (!this.isDead) this.bodyMesh.material.color.setHex(prevColor);
            }, 150);
        }
        
        if (pushX !== 0 || pushZ !== 0) {
            const nextX = this.meshGroup.position.x + pushX;
            const nextZ = this.meshGroup.position.z + pushZ;
            // 简单的受击碰撞滑动
            if (!this.checkCollision(nextX, this.meshGroup.position.z)) {
                this.meshGroup.position.x = Math.max(-49, Math.min(49, nextX));
            }
            if (!this.checkCollision(this.meshGroup.position.x, nextZ)) {
                this.meshGroup.position.z = Math.max(-49, Math.min(49, nextZ));
            }
        }

        const statsEl = document.getElementById(`p${this.id}-stats`);
        if (statsEl) {
            statsEl.classList.remove('flashing');
            void statsEl.offsetWidth; // reset animation
            statsEl.classList.add('flashing');
        }

        this.updateUI();
    }

    checkCollision(x, z) {
        const pr = 0.6; 
        for (let i = 0; i < this.world.blocks.length; i++) {
            const bx = this.world.blocks[i].mesh.position.x;
            const bz = this.world.blocks[i].mesh.position.z;
            if (Math.abs(bx - x) < 1.0 + pr && Math.abs(bz - z) < 1.0 + pr) {
                return true;
            }
        }
        for (let i = 0; i < this.world.barrels.length; i++) {
            if (this.world.barrels[i].isExploded) continue;
            const bx = this.world.barrels[i].mesh.position.x;
            const bz = this.world.barrels[i].mesh.position.z;
            if (Math.abs(bx - x) < 0.8 + pr && Math.abs(bz - z) < 0.8 + pr) return true;
        }
        return false;
    }

    update(dt, projectileSystem, isPaused, zombieManager, alivePlayers) {
        if (isPaused) return; // Note we don't return if isDead here, let it tick
        
        if (this.isDead) {
            const healthUI = document.getElementById(this.id === 1 ? 'p1-health' : 'p2-health');
            if (this.waitingForRespawn) {
                if (healthUI) healthUI.innerHTML = `<span style="font-size:14px; color:#ffcc00; animation: blink 1s infinite;">重伤！按 [${this.id===1?'空格':'回车'}] 呼叫增援</span>`;
                return;
            }
            
            this.respawnTimer -= dt;
            if (healthUI) healthUI.textContent = `抢救中: ${Math.ceil(this.respawnTimer)}s`;
            
            if (this.respawnTimer <= 0) {
                // Return to life
                this.isDead = false;
                this.health = 100;
                this.meshGroup.visible = true;
                this.invulnerableTimer = 2.0; // 2 sec iframe upon respawn
                this.updateUI();
                if (this.audioManager) this.audioManager.playTone(600, "square", 0.2, 0); 
            }
            return;
        }

        if (this.invulnerableTimer > 0) this.invulnerableTimer -= dt;

        if (this.hasDrone) {
            this.droneMesh.visible = true;
            this.droneMesh.rotation.y += dt * 3.0;
            this.droneMesh.position.y = 2.0 + Math.sin(performance.now() * 0.005) * 0.3;
            
            this.droneTimer += dt;
            if (this.droneTimer > 0.4 && zombieManager?.zombies?.length > 0) { 
                this.droneTimer = 0;
                let nearestZ = null;
                let minDist = 25; // drone vision range
                for (const z of zombieManager.zombies) {
                    const dist = this.meshGroup.position.distanceTo(z.mesh.position);
                    if (dist < minDist) {
                        minDist = dist;
                        nearestZ = z;
                    }
                }
                if (nearestZ) {
                    const muzzle = new THREE.Vector3();
                    this.droneMesh.getWorldPosition(muzzle);
                    const targetPos = nearestZ.mesh.position.clone();
                    targetPos.y += 0.5;
                    const dir = new THREE.Vector3().subVectors(targetPos, muzzle).normalize();
                    projectileSystem.spawnBullet(muzzle, dir, '#00ffff', 'drone');
                    if (this.audioManager) this.audioManager.playShoot('drone');
                }
            }
        }

        // Orbit drone logic
        if (this.hasOrbitDrone) {
            this.orbitDroneMesh.visible = true;
            this.orbitAngle += dt * 6.0;
            const r = 3.5;
            const ox = Math.cos(this.orbitAngle) * r;
            const oz = Math.sin(this.orbitAngle) * r;
            this.orbitDroneMesh.position.set(ox, 1.0, oz);
            this.orbitDroneMesh.rotation.y += dt * 15;
            
            if (zombieManager && zombieManager.zombies) {
                for (let j = zombieManager.zombies.length - 1; j >= 0; j--) {
                    const z = zombieManager.zombies[j];
                    const dx = (this.meshGroup.position.x + ox) - z.mesh.position.x;
                    const dz = (this.meshGroup.position.z + oz) - z.mesh.position.z;
                    if (dx*dx + dz*dz < 2.5) {
                        z.hp -= 200 * dt; // 高频切割
                        z.mesh.position.x -= dx * 0.1; 
                        z.mesh.position.z -= dz * 0.1;
                        // Not killing here to avoid double splice issue, letting main damage tick or weapons kill
                    }
                }
            }
        }

        // Heal drone logic
        if (this.hasHealDrone) {
            this.healDroneMesh.visible = true;
            this.healDroneMesh.rotation.y += dt;
            this.healDroneMesh.position.y = 2.5 + Math.sin(performance.now()*0.005)*0.2;
            this.healTimer += dt;
            if (this.healTimer > 1.5) {
                this.healTimer = 0;
                if (alivePlayers) {
                    for (const p of alivePlayers) {
                        const distSq = p.meshGroup.position.distanceToSquared(this.meshGroup.position);
                        if (distSq < 100) { // 半径10格内回血
                            p.health = Math.min(100, p.health + 5);
                            p.updateUI();
                        }
                    }
                }
                if (this.audioManager) this.audioManager.playTone(800, "sine", 0.05, 200);
            }
        }

        let dx = 0, dz = 0;
        if (this.keys.up) dz -= 1;
        if (this.keys.down) dz += 1;
        if (this.keys.left) dx -= 1;
        if (this.keys.right) dx += 1;

        if (dx !== 0 || dz !== 0) {
            const length = Math.sqrt(dx*dx + dz*dz);
            dx /= length;
            dz /= length;
            
            this.lookDir.set(dx, 0, dz); // 朝向八个方向
            
            const nextX = this.meshGroup.position.x + dx * this.speed * dt;
            const nextZ = this.meshGroup.position.z + dz * this.speed * dt;

            if (!this.checkCollision(nextX, this.meshGroup.position.z)) {
                this.meshGroup.position.x = Math.max(-49, Math.min(49, nextX));
            }
            if (!this.checkCollision(this.meshGroup.position.x, nextZ)) {
                this.meshGroup.position.z = Math.max(-49, Math.min(49, nextZ));
            }
        }

        // 以平滑的速度转身转向移动方向
        const targetPos = this.meshGroup.position.clone().add(this.lookDir);
        this.meshGroup.lookAt(targetPos);

        if (this.keys.shoot) {
            const now = performance.now() / 1000;
            const wp = this.weapons[this.currentWeaponIndex];
            if (now - this.lastShootTime > wp.cooldown) {
                if (wp.ammo > 0) {
                    this.shoot(projectileSystem, wp);
                    if (wp.ammo !== Infinity) wp.ammo--;
                    this.updateUI();
                    this.lastShootTime = now;
                } else {
                    this.switchWeapon(0);
                }
            }
        }
    }

    shoot(projectileSystem, weapon) {
        let muzzlePos = new THREE.Vector3();
        if (weapon.dual) {
            if (this.leftFireNext) this.leftGunMesh.getWorldPosition(muzzlePos);
            else this.gunMesh.getWorldPosition(muzzlePos);
            this.leftFireNext = !this.leftFireNext;
        } else {
            this.gunMesh.getWorldPosition(muzzlePos);
            if (weapon.rocket) {
                const dir = new THREE.Vector3();
                this.meshGroup.getWorldDirection(dir);
                muzzlePos.addScaledVector(dir, 1.2); 
            }
        }
        
        const baseDir = new THREE.Vector3();
        this.meshGroup.getWorldDirection(baseDir); 
        
        if (weapon.laser) {
            // Instant laser trigger
            projectileSystem.spawnBullet(muzzlePos, baseDir.clone(), weapon.color, 'instant_laser');
        } else {
            for (let i = 0; i < weapon.count; i++) {
                const dir = baseDir.clone();
                if (weapon.spread > 0) {
                    dir.x += (Math.random() - 0.5) * weapon.spread;
                    dir.z += (Math.random() - 0.5) * weapon.spread;
                    dir.normalize();
                }
                projectileSystem.spawnBullet(muzzlePos, dir, weapon.color, weapon.shotgun ? 'shotgun' : (weapon.rocket ? 'rocket' : 'normal'));
            }
        }
        
        if (weapon.laser && this.audioManager) this.audioManager.playLaser();
        else if (this.audioManager) this.audioManager.playShoot(weapon.name);
    }
}
