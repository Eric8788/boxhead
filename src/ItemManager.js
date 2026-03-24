import * as THREE from 'three';

export class ItemManager {
    constructor(scene, onPickup) {
        this.scene = scene;
        this.items = []; 
        this.onPickup = onPickup;
    }

    dropSpecificItem(position, typeName) {
        const group = new THREE.Group();
        group.position.copy(position);
        group.position.y = 0.5;
        let lightColor = 0x00ffff;
        
        if (typeName === '僚机核心') {
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshStandardMaterial({color:0x00ffff, emissive:0x0055aa}));
            group.add(mesh);
        } else if (typeName === '环卫僚机核心') {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.8), new THREE.MeshStandardMaterial({color:0xff00ff, emissive:0xaa00aa}));
            group.add(mesh);
            lightColor = 0xff00ff;
        } else if (typeName === '医疗僚机核心') {
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshStandardMaterial({color:0x00ff00, emissive:0x00aa00}));
            group.add(mesh);
            lightColor = 0x00ff00;
        } else if (typeName === '护甲基站核心') {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshStandardMaterial({color:0xcccccc, emissive:0x666666}));
            group.add(mesh);
            lightColor = 0xcccccc;
        } else if (typeName === '环卫僚机核心') {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.8), new THREE.MeshStandardMaterial({color:0xff00ff, emissive:0xaa00aa}));
            group.add(mesh);
            lightColor = 0xff00ff;
        } else if (typeName === '医疗僚机核心') {
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshStandardMaterial({color:0x00ff00, emissive:0x00aa00}));
            group.add(mesh);
            lightColor = 0x00ff00;
        } else if (typeName === '护甲基站核心') {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshStandardMaterial({color:0xcccccc, emissive:0x666666}));
            group.add(mesh);
            lightColor = 0xcccccc;
        }
        
        const light = new THREE.PointLight(lightColor, 2, 4);
        group.add(light);
        this.scene.add(group);
        this.items.push({ group, type: typeName, age: 0 });
    }

    dropItem(position) {
        if (Math.random() > 0.4) return;

        const typeInit = Math.floor(Math.random() * 4);
        
        const group = new THREE.Group();
        group.position.copy(position);
        group.position.y = 0.5;

        let lightColor = 0xffffff;
        let type = '';
        const rf = Math.random();
        
        if (typeInit === 0) {
            if (rf < 0.5) {
                // Health 箱子红十字感
                type = '血量';
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6), new THREE.MeshStandardMaterial({color:0xff0000, emissive:0x330000}));
                group.add(mesh);
                lightColor = 0xff0000;
            } else {
                // 护甲片蓝灰色扁平状
                type = '护甲片';
                const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.15), new THREE.MeshStandardMaterial({color:0x88aaff, emissive:0x224488}));
                mesh.rotation.x = Math.PI / 6;
                group.add(mesh);
                lightColor = 0x88aaff;
            }
        } else {
            // For weapon drops, determine specific weapon type
            const r2 = Math.random();
            if (r2 < 0.2) type = '霰弹枪';
            else if (r2 < 0.4) type = '双枪';
            else if (r2 < 0.5) type = '火箭筒';
            else if (r2 < 0.6) type = '激光枪';
            else if (r2 < 0.75) type = '墙体包';
            else if (r2 < 0.85) type = '炸药包';
            else type = '地雷包';

            // Create weapon mesh based on type
            if (type === '霰弹枪') {
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 1.2), new THREE.MeshStandardMaterial({color:0x8b4513}));
                group.add(mesh);
                lightColor = 0xff3300;
            } else if (type === '双枪') {
                const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.6), new THREE.MeshStandardMaterial({color:0x33ccff}));
                m1.position.x = 0.2;
                const m2 = m1.clone();
                m2.position.x = -0.2;
                group.add(m1, m2);
                lightColor = 0x33ccff;
            } else if (type === '火箭筒') {
                const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.5), new THREE.MeshStandardMaterial({color:0x228b22}));
                mesh.rotation.x = Math.PI/2;
                group.add(mesh);
                lightColor = 0xffaa00;
            } else if (type === '激光枪') {
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, 0.8), new THREE.MeshStandardMaterial({color:0x00ffff}));
                group.add(mesh);
                lightColor = 0x00ffff;
            } else if (type === '墙体包') {
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshStandardMaterial({color:0x888888}));
                group.add(mesh);
                lightColor = 0xaaaaaa;
            } else if (type === '炸药包') {
                const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.6), new THREE.MeshStandardMaterial({color:0xcc0000}));
                group.add(mesh);
                lightColor = 0xff3300;
            } else if (type === '地雷包') {
                const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1), new THREE.MeshStandardMaterial({color:0x333333}));
                group.add(mesh);
                lightColor = 0x555555;
            }
        }

        const light = new THREE.PointLight(lightColor, 2, 4);
        group.add(light);
        
        this.scene.add(group);
        this.items.push({ group, type, age: 0 });
    }

    update(dt, alivePlayers) {
        if (alivePlayers.length === 0) return;

        for (let i = this.items.length - 1; i >= 0; i--) {
            const item = this.items[i];
            item.group.rotation.y += dt * 2.0; 
            item.age += dt;
            item.group.position.y = 0.5 + Math.sin(item.age * 4) * 0.2; // 漂浮发亮特效

            if (item.age > 15) { 
                this.scene.remove(item.group);
                this.items.splice(i, 1);
                continue;
            }

            let picked = false;
            for (const p of alivePlayers) {
                const dx = p.meshGroup.position.x - item.group.position.x;
                const dz = p.meshGroup.position.z - item.group.position.z;
                if (dx*dx + dz*dz < 2.0) { 
                    this.applyItem(item.type, p);
                    this.scene.remove(item.group);
                    this.items.splice(i, 1);
                    picked = true;
                    break;
                }
            }
            if (picked) continue;
        }
    }

    applyItem(type, player) {
        if (type === '血量') {
            player.health = Math.min(100, player.health + 25);
            if (this.onPickup) this.onPickup("获得 医疗急救包 +25HP", "#ff4444");
        } else if (type === '墙体包') {
            player.inventory.wall += 5;
            if (this.onPickup) this.onPickup(`获得 墙体 +5`, '#aaaaaa');
        } else if (type === '炸药包') {
            player.inventory.barrel += 3;
            if (this.onPickup) this.onPickup(`获得 炸药桶 +3`, '#ff3300');
        } else if (type === '地雷包') {
            player.inventory.mine += 3;
            if (this.onPickup) this.onPickup(`获得 破片地雷 +3`, '#555555');
        } else if (type === '护甲片') {
            player.armor += 15;
            if (this.onPickup) this.onPickup(`获得 能量护甲片 +15盾`, '#88aaff');
        } else if (type === '僚机核心') {
            player.hasDrone = true;
            if (this.onPickup) this.onPickup(`[史诗] 解锁 智能浮游僚机！`, '#00ffff');
        } else if (type === '环卫僚机核心') {
            player.hasOrbitDrone = true;
            if (this.onPickup) this.onPickup(`[史诗] 解锁 斩雷光剑！`, '#ff00ff');
        } else if (type === '医疗僚机核心') {
            player.hasHealDrone = true;
            if (this.onPickup) this.onPickup(`[史诗] 解锁 晶体治疗仪！`, '#00ff00');
        } else if (['霰弹枪', '双枪', '火箭筒', '激光枪'].includes(type)) {
            const wp = player.weapons.find(w => w.name === type);
            if (wp) {
                let addAmmo = 10;
                if (type === '霰弹枪') addAmmo = 15;
                if (type === '双枪') addAmmo = 100;
                if (type === '火箭筒') addAmmo = 5;
                if (type === '激光枪') addAmmo = 20;
                wp.ammo += addAmmo; 
                if (this.onPickup) this.onPickup(`获得 ${type}弹匣 +${addAmmo}`, wp.color);
            }
        }
        player.updateUI(); 
    }
}
