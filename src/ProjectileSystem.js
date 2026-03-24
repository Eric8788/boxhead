import * as THREE from 'three';

export class ProjectileSystem {
    constructor(scene) {
        this.scene = scene;
        this.bullets = [];
        
        this.bulletGeo = new THREE.BoxGeometry(0.15, 0.15, 1.0);
        this.rocketGeo = new THREE.SphereGeometry(0.5, 8, 8); // 球形火箭
        this.enemyGeo = new THREE.SphereGeometry(0.4, 8, 8);  // 敌方球形弹幕
    }

    spawnBullet(position, direction, hexColor, type = 'normal') {
        if (type === 'instant_laser') {
            const length = 40;
            const geo = new THREE.CylinderGeometry(0.3, 0.05, length, 8); // 由粗变细
            geo.translate(0, length / 2, 0); 
            geo.rotateX(Math.PI / 2); 
            const mat = new THREE.MeshBasicMaterial({ color: 0xffff00, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }); // Yellow光束
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.copy(position);
            mesh.lookAt(position.clone().add(direction));
            this.scene.add(mesh);
            this.bullets.push({ mesh, direction, type, age: 0, length });
            return;
        }

        const mat = new THREE.MeshBasicMaterial({ color: hexColor });
        let finalGeo = this.bulletGeo;
        if (type === 'rocket') finalGeo = this.rocketGeo;
        if (type === 'enemy') {
            finalGeo = this.enemyGeo;
            mat.color.setHex(0xb800e6); // 强制紫色球形
        }
        
        let speed = 45;
        if (type === 'rocket') speed = 25;
        if (type === 'enemy') speed = 18;
        if (type === 'shotgun') speed = 40;

        const mesh = new THREE.Mesh(finalGeo, mat);
        mesh.position.copy(position);
        
        const target = position.clone().add(direction);
        mesh.lookAt(target);

        this.scene.add(mesh);
        
        const b = { mesh, direction, type, speed, age: 0 };
        this.bullets.push(b);
    }

    checkWallCollision(x, z, world) {
        for (let i = 0; i < world.blocks.length; i++) {
            const bx = world.blocks[i].mesh.position.x;
            const bz = world.blocks[i].mesh.position.z;
            if (Math.abs(bx - x) < 1.0 && Math.abs(bz - z) < 1.0) {
                return true; 
            }
        }
        return false;
    }

    update(dt, zombieManager, itemManager, isPaused, world, alivePlayers, audioManager) {
        if (isPaused) return;

        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            
            if (b.type === 'instant_laser') {
                if (b.age === 0) {
                    // One-time damage check on frame 0
                    for (let j = zombieManager.zombies.length - 1; j >= 0; j--) {
                        const z = zombieManager.zombies[j];
                        const zPos = z.mesh.position;
                        const pos = b.mesh.position;
                        const v = new THREE.Vector3().subVectors(zPos, pos);
                        const t = v.dot(b.direction);
                        if (t > 0 && t < b.length) {
                            const proj = pos.clone().add(b.direction.clone().multiplyScalar(t));
                            const distSq = zPos.distanceToSquared(proj);
                            const hitRadius = z.type === 3 ? 3.0 : 1.2;
                            if (distSq < hitRadius * hitRadius) {
                                z.hp -= 300; // 贯穿巨大伤害
                                if (z.hp <= 0) zombieManager.killZombie(j, itemManager);
                            }
                        }
                    }
                }
                
                b.age += dt;
                b.mesh.material.opacity = 0.9 * (1 - b.age / 0.3); // 0.3s fade out
                if (b.age >= 0.3) {
                    this.removeBullet(i);
                }
                continue;
            }

            b.mesh.position.x += b.direction.x * b.speed * dt;
            b.mesh.position.z += b.direction.z * b.speed * dt;
            b.age += dt;

            let maxAge = 2.0;
            if (b.type === 'rocket') maxAge = 4.0;
            if (b.type === 'shotgun') maxAge = 0.35; // 短射程
            if (b.age > maxAge) {
                this.removeBullet(i);
                continue;
            }

            // 撞墙子弹销毁
            if (this.checkWallCollision(b.mesh.position.x, b.mesh.position.z, world)) {
                if (b.type === 'rocket') {
                    this.createExplosion(b.mesh.position, zombieManager, alivePlayers, itemManager, world, 2.5, audioManager);
                }
                this.removeBullet(i);
                continue;
            }

            // 1. 敌方子弹判定所有存活玩家
            if (b.type === 'enemy') {
                let hitPlayer = false;
                for (const p of alivePlayers) {
                    const dx = p.meshGroup.position.x - b.mesh.position.x;
                    const dz = p.meshGroup.position.z - b.mesh.position.z;
                    if (dx*dx + dz*dz < 1.5) {
                        const hitDist = Math.sqrt(dx*dx + dz*dz) || 0.1;
                        p.takeDamage(15, (dx/hitDist)*0.5, (dz/hitDist)*0.5);
                        hitPlayer = true;
                        break;
                    }
                }
                if (hitPlayer) {
                    this.removeBullet(i);
                    continue;
                }
            }

            let hit = false;
            let hitPos = null;

            // 2. 判定油桶
            for (let k = world.barrels.length - 1; k >= 0; k--) {
                const barrel = world.barrels[k];
                if (barrel.isExploded) continue;
                const dx = b.mesh.position.x - barrel.mesh.position.x;
                const dz = b.mesh.position.z - barrel.mesh.position.z;
                if (dx*dx + dz*dz < 1.0) {
                    hit = true;
                    hitPos = barrel.mesh.position.clone();
                    this.explodeBarrel(k, world, zombieManager, alivePlayers, itemManager, audioManager);
                    break;
                }
            }

            if (!hit && b.type !== 'enemy') {
                // 3. 判定丧尸
                for (let j = zombieManager.zombies.length - 1; j >= 0; j--) {
                    const z = zombieManager.zombies[j];
                    const dx = b.mesh.position.x - z.mesh.position.x;
                    const dz = b.mesh.position.z - z.mesh.position.z;
                    
                    const radiusSq = z.type === 3 ? 4.0 : 1.44; 
                    if (dx*dx + dz*dz < radiusSq) {
                        let dmg = 25;
                        if (b.type === 'rocket') dmg = 150;
                        if (b.type === 'drone') dmg = 45;
                        z.hp -= dmg;
                        
                        // 击退
                        z.mesh.position.x += b.direction.x * 0.8;
                        z.mesh.position.z += b.direction.z * 0.8;

                        if (z.hp <= 0) zombieManager.killZombie(j, itemManager);
                        else if (audioManager) audioManager.playZombieHit();
                        
                        hit = true;
                        hitPos = b.mesh.position.clone();
                        break;
                    }
                }
            }

            if (hit) {
                if (b.type === 'rocket' && hitPos) {
                    this.createExplosion(hitPos, zombieManager, alivePlayers, itemManager, world, 2.5, audioManager);
                }
                this.removeBullet(i);
            }
        }

        // Handle Audio Loops
        const hasRocket = this.bullets.some(b => b.type === 'rocket');
        if (hasRocket && audioManager) audioManager.startRocketRoar();
        else if (!hasRocket && audioManager) audioManager.stopRocketRoar();

        // 4. 判断地雷踩踏与延时引爆
        for (let i = world.mines.length - 1; i >= 0; i--) {
            const m = world.mines[i];
            if (m.isExploded) continue;
            
            // 如果已触发，开始倒计时
            if (m.isTriggered) {
                m.triggerTimer += dt;
                
                // 警报红白闪烁特效
                if (Math.floor(m.triggerTimer * 10) % 2 === 0) {
                    m.mesh.material.color.setHex(0xffffff);
                } else {
                    m.mesh.material.color.setHex(0xff0000);
                }
                
                if (m.triggerTimer > 1.0) { // 1秒后爆炸
                    m.isExploded = true;
                    world.scene.remove(m.mesh);
                    this.createExplosion(m.mesh.position, zombieManager, alivePlayers, itemManager, world, 2.5, audioManager);
                }
                continue;
            }

            let stepped = false;
            for (let j = 0; j < zombieManager.zombies.length; j++) {
                const z = zombieManager.zombies[j];
                const dx = m.mesh.position.x - z.mesh.position.x;
                const dz = m.mesh.position.z - z.mesh.position.z;
                if (dx*dx + dz*dz < 1.0) {
                    stepped = true;
                    break;
                }
            }
            if (stepped) {
                m.isTriggered = true;
                m.triggerTimer = 0;
                if (audioManager) audioManager.playTone(1600, "square", 0.1, 0); // 滴嘟高音提示
            }
        }
    }

    explodeBarrel(index, world, zombieManager, alivePlayers, itemManager, audioManager) {
        const barrel = world.barrels[index];
        barrel.isExploded = true;
        world.scene.remove(barrel.mesh);
        this.createExplosion(barrel.mesh.position, zombieManager, alivePlayers, itemManager, world, 3.5, audioManager); 
    }

    createExplosion(pos, zombieManager, alivePlayers, itemManager, world, radius = 5.0, audioManager) {
        if (audioManager) audioManager.playExplosion();
        
        const exGeo = new THREE.SphereGeometry(radius, 16, 16);
        const exMat = new THREE.MeshBasicMaterial({ color: 0xff3300, transparent: true, opacity: 0.9 });
        const exMesh = new THREE.Mesh(exGeo, exMat);
        exMesh.position.copy(pos);
        this.scene.add(exMesh);

        let scale = 0.1;
        const interval = setInterval(() => {
            scale += 0.2;
            exMesh.scale.set(scale, scale, scale);
            exMesh.material.opacity -= 0.1;
            if (exMesh.material.opacity <= 0) {
                clearInterval(interval);
                this.scene.remove(exMesh);
            }
        }, 30);

        for (let j = zombieManager.zombies.length - 1; j >= 0; j--) {
            const z = zombieManager.zombies[j];
            const dx = z.mesh.position.x - pos.x;
            const dz = z.mesh.position.z - pos.z;
            const distSq = dx*dx + dz*dz;
            if (distSq < radius*radius) { 
                z.hp -= Math.max(2, 6 - Math.sqrt(distSq)); 
                
                // 爆炸强力击退
                const dist = Math.sqrt(distSq) || 0.1;
                z.mesh.position.x += (dx/dist) * 2.0;
                z.mesh.position.z += (dz/dist) * 2.0;

                if (z.hp <= 0) zombieManager.killZombie(j, itemManager);
            }
        }

        // 对所有玩家结算爆炸伤害
        for (const p of alivePlayers) {
            const px = p.meshGroup.position.x - pos.x;
            const pz = p.meshGroup.position.z - pos.z;
            const distSq = px*px + pz*pz;
            if (distSq < radius*radius) {
                const exDist = Math.sqrt(distSq) || 0.1;
                p.takeDamage(15, (px/exDist)*2.0, (pz/exDist)*2.0);
            }
        }

        for (let k = world.barrels.length - 1; k >= 0; k--) {
            const b = world.barrels[k];
            if (!b.isExploded) {
                const bx = pos.x - b.mesh.position.x;
                const bz = pos.z - b.mesh.position.z;
                if (bx*bx + bz*bz < (radius*radius + 2)) {
                    this.explodeBarrel(k, world, zombieManager, alivePlayers, itemManager, audioManager);
                }
            }
        }
        
        // 排雷诱导引爆
        for (let k = world.mines.length - 1; k >= 0; k--) {
            const m = world.mines[k];
            if (!m.isExploded) {
                const mx = pos.x - m.mesh.position.x;
                const mz = pos.z - m.mesh.position.z;
                if (mx*mx + mz*mz < (radius*radius + 1)) {
                    m.isTriggered = true; // 连环触发而不直接销毁，带感
                    m.triggerTimer = 0;
                }
            }
        }
    }

    removeBullet(index) {
        this.scene.remove(this.bullets[index].mesh);
        this.bullets.splice(index, 1);
    }
}
