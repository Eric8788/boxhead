import * as THREE from 'three';

export class World {
    constructor() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x222222);

        this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
        
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        document.getElementById('app').appendChild(this.renderer.domElement);

        this.blocks = [];  // 环境障碍物墙壁方块 (2x2)
        this.barrels = []; // 汽油桶
        this.mines = [];   // 破片地雷

        this.wallMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
        this.wallGeo = new THREE.BoxGeometry(2, 2, 2);

        this.barrelGeo = new THREE.CylinderGeometry(0.8, 0.8, 1.8, 16);
        this.barrelMat = new THREE.MeshStandardMaterial({ color: 0xcc2222, roughness: 0.7, metalness: 0.5 });

        this.mineGeo = new THREE.CylinderGeometry(0.6, 0.6, 0.2, 12);
        this.mineMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x110000 });

        this.initLights();
        this.initGround();

        window.addEventListener('resize', this.onResize.bind(this));
    }

    initLights() {
        const ambient = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambient);

        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(20, 60, 20);
        dirLight.castShadow = true;
        dirLight.shadow.camera.left = -60;
        dirLight.shadow.camera.right = 60;
        dirLight.shadow.camera.top = 60;
        dirLight.shadow.camera.bottom = -60;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        this.scene.add(dirLight);
    }

    initGround() {
        const geo = new THREE.PlaneGeometry(100, 100);
        const mat = new THREE.MeshStandardMaterial({ color: 0x333333 });
        this.ground = new THREE.Mesh(geo, mat);
        this.ground.rotation.x = -Math.PI / 2;
        this.ground.receiveShadow = true;
        this.scene.add(this.ground);

        const grid = new THREE.GridHelper(100, 50, 0x000000, 0x000000);
        grid.position.y = 0.01;
        grid.material.opacity = 0.3;
        grid.material.transparent = true;
        this.scene.add(grid);

        // 初始化围墙
        const edgeMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
        const topWall = new THREE.Mesh(new THREE.BoxGeometry(100, 4, 4), edgeMat); topWall.position.set(0, 2, -52); topWall.castShadow = true; this.scene.add(topWall);
        const botWall = new THREE.Mesh(new THREE.BoxGeometry(100, 4, 4), edgeMat); botWall.position.set(0, 2, 52); botWall.castShadow = true; this.scene.add(botWall);
        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 108), edgeMat); leftWall.position.set(-52, 2, 0); leftWall.castShadow = true; this.scene.add(leftWall);
        const rightWall = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 108), edgeMat); rightWall.position.set(52, 2, 0); rightWall.castShadow = true; this.scene.add(rightWall);

        // 随机在地图生成地形方块建筑群 (大量增加)
        for(let i=0; i<40; i++) {
            let bx = Math.round((Math.random() - 0.5) * 40) * 2; // 取偶数网格
            let bz = Math.round((Math.random() - 0.5) * 40) * 2;
            
            // 安全区逻辑：避开出生点 (-4,0) 和 (4,0) 及周边
            if (Math.abs(bx) < 10 && Math.abs(bz) < 10) continue; 
            
            this.addBlock(bx, bz);
            // 连带着生成周围的，造城墙感 (且新块同样过滤中心区)
            if (Math.random() > 0.5 && !(Math.abs(bx+2) < 10 && Math.abs(bz) < 10)) this.addBlock(bx+2, bz);
            if (Math.random() > 0.5 && !(Math.abs(bx) < 10 && Math.abs(bz+2) < 10)) this.addBlock(bx, bz+2);
        }

        // 修改：开局极少量桶
        for (let i = 0; i < 5; i++) {
            let bx = Math.round((Math.random() - 0.5) * 40) * 2;
            let bz = Math.round((Math.random() - 0.5) * 40) * 2;
            if (Math.abs(bx) < 10 && Math.abs(bz) < 10) continue;
            this.addBarrel(bx, bz);
        }
    }

    addBlock(x, z) {
        // 防止重叠检查
        const hits = this.blocks.filter(b => Math.abs(b.mesh.position.x - x) < 0.1 && Math.abs(b.mesh.position.z - z) < 0.1);
        if (hits.length > 0) return;

        const mesh = new THREE.Mesh(this.wallGeo, this.wallMat);
        mesh.position.set(x, 1.0, z); // 2高
        mesh.castShadow = true;
        this.scene.add(mesh);
        this.blocks.push({ mesh });
    }

    addBarrel(x, z) {
        const mesh = new THREE.Mesh(this.barrelGeo, this.barrelMat);
        mesh.position.set(x, 0.9, z);
        mesh.castShadow = true;
        this.scene.add(mesh);
        this.barrels.push({ mesh, isExploded: false });
    }

    addMine(x, z) {
        const mesh = new THREE.Mesh(this.mineGeo, this.mineMat);
        mesh.position.set(x, 0.1, z); // 贴地
        
        // 发光核心
        const core = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.2), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
        mesh.add(core);

        this.scene.add(mesh);
        this.mines.push({ mesh, isExploded: false });
    }

    onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    render() {
        this.renderer.render(this.scene, this.camera);
    }
}
