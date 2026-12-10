// 宣告全域陣列，用來儲存所有會移動的 NPC 路人、寵物與腳踏車公仔
let movingAgents = [];
// 宣告全域陣列，用來儲存噴泉水珠粒子
let fountainParticles = [];
// 宣告全域陣列，用來儲存場景中會持續旋轉、漂浮或擺動的小裝置
let animatedProps = [];
// 宣告全域陣列，用來儲存會飛行的鳥/蝴蝶與會游動的小鴨子
let roamingCreatures = [];
// 宣告全域陣列，儲存所有靜態障礙物碰撞體：{ x, z, radius }
let staticObstacles = [];
// 宣告全域陣列，儲存可行走陸地矩形：{ minX, maxX, minZ, maxZ, y }
let walkableZones = [];
// 宣告全域變數，儲存本地玩家角色控制物件
let playerAgent = null;
// 宣告全域變數，儲存點擊目的地指示圈網格
let moveTargetRing = null;
// 宣告物件表，儲存其他連線玩家：{ id, nickname, config, mesh, targetPos, pet, signature }
let remotePlayers = {};

// 輔助函式：註冊圓形碰撞障礙物
function registerObstacle(x, z, radius) {
  staticObstacles.push({ x: x, z: z, radius: radius });
}

// 輔助函式：建立完整膠囊網格
function createCapsuleMesh(radius, length, material, castShadow = true, receiveShadow = false) {
  const capGroup = new THREE.Group();
  const bodyGeo = new THREE.CylinderGeometry(radius, radius, length, 12);
  const bodyMesh = new THREE.Mesh(bodyGeo, material);
  bodyMesh.castShadow = castShadow;
  bodyMesh.receiveShadow = receiveShadow;
  capGroup.add(bodyMesh);

  const topCapGeo = new THREE.SphereGeometry(radius, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const topCap = new THREE.Mesh(topCapGeo, material);
  topCap.position.y = length / 2;
  topCap.castShadow = castShadow;
  capGroup.add(topCap);

  const botCapGeo = new THREE.SphereGeometry(radius, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const botCap = new THREE.Mesh(botCapGeo, material);
  botCap.position.y = -length / 2;
  botCap.castShadow = castShadow;
  capGroup.add(botCap);

  return capGroup;
}

// 建立黃黑斜條紋動態貼圖的函式
function createHazardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f5c71a';
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = '#1e1e1e';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 112, 128);
    ctx.lineTo(i - 128, 128);
    ctx.closePath();
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 1);
  return texture;
}

// 建立主要場景
function buildScene(scene) {
  movingAgents = [];
  fountainParticles = [];
  animatedProps = [];
  roamingCreatures = [];
  staticObstacles = [];
  walkableZones = [];
  playerAgent = null;
  remotePlayers = {};

  // 1. 建立淡藍色水面
  const waterGeo = new THREE.PlaneGeometry(320, 320);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0xaee2f5,
    roughness: 0.3,
    metalness: 0.1
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0;
  water.receiveShadow = true;
  scene.add(water);

  // 建立滑鼠點擊目的地提示圓環
  const targetRingGeo = new THREE.RingGeometry(0.35, 0.65, 24);
  const targetRingMat = new THREE.MeshBasicMaterial({
    color: 0xff595e,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85
  });
  moveTargetRing = new THREE.Mesh(targetRingGeo, targetRingMat);
  moveTargetRing.rotation.x = -Math.PI / 2;
  moveTargetRing.visible = false;
  scene.add(moveTargetRing);

  // 2. 建立三塊方形平台並登錄可行走陸地區域
  const hazardTex = createHazardTexture();
  const topMat = new THREE.MeshStandardMaterial({ color: 0xe2e6ea, roughness: 0.8 });
  const sideMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.6 });
  const bottomMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
  const platformMaterials = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];

  const platformsData = [
    { x: -24, z: -12, w: 22, d: 22 },
    { x: 10,  z: -12, w: 22, d: 22 },
    { x: 10,  z: 22,  w: 22, d: 22 }
  ];

  const pHeight = 2;
  platformsData.forEach(p => {
    const geo = new THREE.BoxGeometry(p.w, pHeight, p.d);
    const mesh = new THREE.Mesh(geo, platformMaterials);
    mesh.position.set(p.x, pHeight / 2, p.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    walkableZones.push({
      minX: p.x - p.w / 2 + 0.7,
      maxX: p.x + p.w / 2 - 0.7,
      minZ: p.z - p.d / 2 + 0.7,
      maxZ: p.z + p.d / 2 - 0.7,
      y: pHeight
    });
  });

  // 3. 建立連接平台的橋樑並登錄可行走通道
  createBridge(scene, -7, 2, -12, 12, 5, 'x');
  walkableZones.push({ minX: -13.5, maxX: -0.5, minZ: -13.8, maxZ: -10.2, y: 2 });

  createBridge(scene, 10, 2, 5, 5, 12, 'z');
  walkableZones.push({ minX: 8.2, maxX: 11.8, minZ: -1.5, maxZ: 11.5, y: 2 });

  // 4. 建立三座小島嶼
  createGrassIsland(scene, -22, 0, 18, 7.5);
  createSandIsland(scene, 28, 0, -14, 7.0);
  createRockIsland(scene, -36, 0, -28, 6.5);

  // 5. 樹木、長椅、路燈與景觀設施
  createPolyTree(scene, -31, 2, -19, 'green');
  createPolyTree(scene, -30, 2, -4,  'purple');
  createPolyTree(scene, -17, 2, -19, 'green');
  createPolyTree(scene, 17,  2, -19, 'purple');
  createPolyTree(scene, 3,   2, -19, 'green');
  createPolyTree(scene, 17,  2, 28,  'green');
  createPolyTree(scene, 3,   2, 28,  'purple');
  createPolyTree(scene, 17,  2, 15,  'green');

  createBench(scene, -24, 2, -19, 0);
  createBench(scene, 17,  2, -12, -Math.PI / 2);
  createBench(scene, 3,   2, 22,  Math.PI / 2);

  createStreetLamp(scene, -15, 2, -16);
  createStreetLamp(scene, 2,   2, -8);
  createStreetLamp(scene, 15,  2, -3);
  createStreetLamp(scene, 6,   2, 13);
  createStreetLamp(scene, 16,  2, 26);

  createFountain(scene, 10, 2, 22);
  createWindmillTower(scene, -29, 2, -18);
  createSignpost(scene, 3, 2, -15, Math.PI / 6);
  createSignpost(scene, -16, 2, -8, -Math.PI / 4);
  createFlowerBed(scene, -20, 2, -4);
  createFlowerBed(scene, 16,  2, -16);
  createFlowerBed(scene, 4,   2, 16);
  createMushroomCluster(scene, -32, 2, -10);
  createMushroomCluster(scene, 18,  2, 20);
  createWaterBuoy(scene, -7, 0, -2);
  createWaterBuoy(scene, 2,  0, 6);
  createWaterBuoy(scene, 22, 0, 10);
  createToyBoat(scene, -12, 0, 12);
  createToyBoat(scene, 24,  0, 4);

  // 6. 飛行生物、游動小鴨、旗幟與小風車
  createFlyingBird(scene, new THREE.Vector3(-5, 9, 4), 11, 0.018, 0xffffff);
  createFlyingBird(scene, new THREE.Vector3(8, 10.5, 8), 9, 0.022, 0xffd166);
  createFlyingButterfly(scene, new THREE.Vector3(-22, 3.8, 18), 4.2, 0.03, 0xff85a1);
  createFlyingButterfly(scene, new THREE.Vector3(10, 4.2, 22), 4.5, 0.028, 0x00bbf9);

  createSwimmingDuck(scene, [
    new THREE.Vector3(-14, 0, 4),
    new THREE.Vector3(-4,  0, 6),
    new THREE.Vector3(-6,  0, 15),
    new THREE.Vector3(-15, 0, 13)
  ], 0.025, 0xffca3a);

  createSwimmingDuck(scene, [
    new THREE.Vector3(18, 0, 2),
    new THREE.Vector3(25, 0, 8),
    new THREE.Vector3(20, 0, 15),
    new THREE.Vector3(16, 0, 9)
  ], 0.022, 0xffffff);

  createWavingFlag(scene, 28, 1.5, -14, 0xff595e);
  createWavingFlag(scene, -22, 1.5, 18, 0x2ec4b6);
  createMiniPinwheel(scene, 16, 2, 12);

  // 7. NPC 走路路人與騎腳踏車公仔
  const walkPath1 = [
    new THREE.Vector3(-30, 2, -8),
    new THREE.Vector3(-18, 2, -8),
    new THREE.Vector3(-18, 2, -15),
    new THREE.Vector3(-30, 2, -15)
  ];
  movingAgents.push(createCuteWalker(scene, walkPath1, 0.035, {
    shirtColor: 0xff595e,
    hairColor: 0x5c3a21,
    hasHat: true,
    hatColor: 0xffca3a,
    hasBackpack: true,
    backpackColor: 0x1982c4,
    hasPet: true,
    petColor: 0xd4a373
  }));

  const walkPath2 = [
    new THREE.Vector3(-20, 2, -10.5),
    new THREE.Vector3(14,  2, -10.5)
  ];
  movingAgents.push(createCuteWalker(scene, walkPath2, 0.04, {
    shirtColor: 0x2ec4b6,
    hairColor: 0x1d1e22,
    hasHat: false,
    hatColor: 0xff9f1c,
    hasBackpack: false,
    backpackColor: 0x8ac926,
    hasPet: true,
    petColor: 0xadb5bd
  }));

  const walkPath3 = [
    new THREE.Vector3(5,  2, 17),
    new THREE.Vector3(15, 2, 17),
    new THREE.Vector3(15, 2, 27),
    new THREE.Vector3(5,  2, 27)
  ];
  movingAgents.push(createCuteWalker(scene, walkPath3, 0.032, {
    shirtColor: 0x9b5de5,
    hairColor: 0xff85a1,
    hasHat: true,
    hatColor: 0xffffff,
    hasBackpack: true,
    backpackColor: 0xf77f00,
    hasPet: false,
    petColor: 0x000000
  }));

  const bikePath1 = [
    new THREE.Vector3(-28, 2, -12),
    new THREE.Vector3(10,  2, -12),
    new THREE.Vector3(10,  2, 16),
    new THREE.Vector3(15,  2, 16)
  ];
  movingAgents.push(createCuteCyclist(scene, bikePath1, 0.085, {
    shirtColor: 0x00bbf9,
    hairColor: 0x6f4518,
    hasHat: true,
    hatColor: 0xff595e,
    hasBackpack: true,
    backpackColor: 0xffca3a
  }));

  const bikePath2 = [
    new THREE.Vector3(14, 2, 28),
    new THREE.Vector3(14, 2, 17),
    new THREE.Vector3(11.5, 2, 14),
    new THREE.Vector3(11.5, 2, -14),
    new THREE.Vector3(6,  2, -14),
    new THREE.Vector3(6,  2, -8)
  ];
  movingAgents.push(createCuteCyclist(scene, bikePath2, 0.075, {
    shirtColor: 0xf15bb5,
    hairColor: 0x22223b,
    hasHat: false,
    hatColor: 0x00f5d4,
    hasBackpack: false,
    backpackColor: 0x9b5de5
  }));
}

// 建立角色網格（供本地玩家與遠端玩家共用）
function buildCharacterMesh(config) {
  const group = new THREE.Group();

  const headRadius = 0.36;
  const bodyRadius = 0.22;
  const bodyCylLen = 0.24;

  const headMat = new THREE.MeshStandardMaterial({ color: 0xffe5d9, roughness: 0.6 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 16, 16), headMat);
  head.position.set(0, 1.32, 0);
  head.castShadow = true;
  group.add(head);

  const hairMat = new THREE.MeshStandardMaterial({ color: config.hairColor || '#3d2314', roughness: 0.7 });
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(headRadius * 1.04, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hair.position.set(0, 1.35, -0.02);
  hair.rotation.x = -0.15;
  hair.castShadow = true;
  group.add(hair);

  if (config.hasHat) {
    const hatMat = new THREE.MeshStandardMaterial({ color: config.hatColor || 0xffca3a, roughness: 0.5 });
    const hatTop = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius * 1.08, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hatMat
    );
    hatTop.position.set(0, 1.42, 0);
    hatTop.castShadow = true;
    group.add(hatTop);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 16), hatMat);
    brim.position.set(0, 1.44, 0.06);
    brim.castShadow = true;
    group.add(brim);
  }

  const shirtMat = new THREE.MeshStandardMaterial({ color: config.shirtColor || '#ff595e', roughness: 0.6 });
  const body = createCapsuleMesh(bodyRadius, bodyCylLen, shirtMat, true, true);
  body.position.set(0, 0.76, 0);
  group.add(body);

  if (config.hasBackpack) {
    const bagMat = new THREE.MeshStandardMaterial({ color: config.backpackColor || 0x1982c4, roughness: 0.6 });
    const bag = createCapsuleMesh(0.16, 0.22, bagMat, true, false);
    bag.position.set(0, 0.80, -0.26);
    group.add(bag);
  }

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.28, 0.94, 0);
  const leftArmMesh = createCapsuleMesh(0.075, 0.24, shirtMat, true, false);
  leftArmMesh.position.set(0, -0.18, 0);
  leftArmPivot.add(leftArmMesh);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.28, 0.94, 0);
  const rightArmMesh = createCapsuleMesh(0.075, 0.24, shirtMat, true, false);
  rightArmMesh.position.set(0, -0.18, 0);
  rightArmPivot.add(rightArmMesh);
  group.add(rightArmPivot);

  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2b2d42, roughness: 0.7 });

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.12, 0.54, 0);
  const leftLegMesh = createCapsuleMesh(0.085, 0.24, pantsMat, true, false);
  leftLegMesh.position.set(0, -0.20, 0);
  leftLegPivot.add(leftLegMesh);
  group.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.12, 0.54, 0);
  const rightLegMesh = createCapsuleMesh(0.085, 0.24, pantsMat, true, false);
  rightLegMesh.position.set(0, -0.20, 0);
  rightLegPivot.add(rightLegMesh);
  group.add(rightLegPivot);

  return {
    group,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot
  };
}

// 建立本地玩家角色
function spawnPlayer(scene, config) {
  if (playerAgent && playerAgent.mesh) {
    scene.remove(playerAgent.mesh);
    if (playerAgent.pet && playerAgent.pet.mesh) {
      scene.remove(playerAgent.pet.mesh);
    }
  }

  const startPos = new THREE.Vector3(10, 2, -12);
  const built = buildCharacterMesh(config);
  const group = built.group;
  group.position.copy(startPos);
  scene.add(group);

  let petAgent = null;
  if (config.hasPet) {
    petAgent = createCutePet(scene, startPos, 0xd4a373);
  }

  playerAgent = {
    nickname: config.nickname || '玩家',
    config: config,
    mesh: group,
    radius: 0.65,
    targetPos: startPos.clone(),
    hasTarget: false,
    speed: 0.11,
    leftArmPivot: built.leftArmPivot,
    rightArmPivot: built.rightArmPivot,
    leftLegPivot: built.leftLegPivot,
    rightLegPivot: built.rightLegPivot,
    pet: petAgent,
    animPhase: 0,
    lastBroadcastTime: 0
  };
}

// 同步遠端玩家列表（由 MP.on('players') 呼叫）
function syncRemotePlayers(scene, playersData, selfId) {
  const incomingIds = new Set();

  const list = Array.isArray(playersData)
    ? playersData
    : Object.entries(playersData || {}).map(([id, p]) => ({ id, ...p }));

  list.forEach(p => {
    const pid = p.id || p.playerId || p.socketId;
    if (!pid || pid === selfId) return;
    incomingIds.add(pid);

    const cfg = p.config || p.avatar || {
      nickname: p.nickname || p.name || '同學',
      shirtColor: p.shirtColor || '#2ec4b6',
      hairColor: p.hairColor || '#3d2314',
      hasHat: p.hasHat !== undefined ? p.hasHat : false,
      hasBackpack: p.hasBackpack !== undefined ? p.hasBackpack : false,
      hasPet: p.hasPet !== undefined ? p.hasPet : false
    };

    const px = typeof p.x === 'number' ? p.x : (p.pos && typeof p.pos.x === 'number' ? p.pos.x : 10);
    const py = typeof p.y === 'number' ? p.y : (p.pos && typeof p.pos.y === 'number' ? p.pos.y : 2);
    const pz = typeof p.z === 'number' ? p.z : (p.pos && typeof p.pos.z === 'number' ? p.pos.z : -12);

    const sig = JSON.stringify({
      shirtColor: cfg.shirtColor,
      hairColor: cfg.hairColor,
      hasHat: !!cfg.hasHat,
      hasBackpack: !!cfg.hasBackpack,
      hasPet: !!cfg.hasPet
    });

    let rp = remotePlayers[pid];
    if (!rp || rp.signature !== sig) {
      if (rp && rp.mesh) {
        scene.remove(rp.mesh);
        if (rp.pet && rp.pet.mesh) scene.remove(rp.pet.mesh);
      }
      const built = buildCharacterMesh(cfg);
      built.group.position.set(px, py, pz);
      scene.add(built.group);

      let pet = null;
      if (cfg.hasPet) {
        pet = createCutePet(scene, new THREE.Vector3(px, py, pz), 0xadb5bd);
      }

      rp = {
        id: pid,
        nickname: cfg.nickname || p.nickname || '同學',
        signature: sig,
        mesh: built.group,
        targetPos: new THREE.Vector3(px, py, pz),
        leftArmPivot: built.leftArmPivot,
        rightArmPivot: built.rightArmPivot,
        leftLegPivot: built.leftLegPivot,
        rightLegPivot: built.rightLegPivot,
        pet: pet,
        animPhase: 0
      };
      remotePlayers[pid] = rp;
    } else {
      rp.nickname = cfg.nickname || p.nickname || rp.nickname;
      rp.targetPos.set(px, py, pz);
    }
  });

  Object.keys(remotePlayers).forEach(pid => {
    if (!incomingIds.has(pid)) {
      const rp = remotePlayers[pid];
      if (rp && rp.mesh) scene.remove(rp.mesh);
      if (rp && rp.pet && rp.pet.mesh) scene.remove(rp.pet.mesh);
      delete remotePlayers[pid];
    }
  });
}

// 更新所有遠端玩家平滑位移與手腳擺動
function updateRemotePlayers() {
  Object.values(remotePlayers).forEach(rp => {
    if (!rp || !rp.mesh) return;
    const diff = new THREE.Vector3().subVectors(rp.targetPos, rp.mesh.position);
    diff.y = 0;
    const dist = diff.length();

    const isMoving = dist > 0.03;
    if (isMoving) {
      rp.mesh.position.lerp(rp.targetPos, 0.22);
      rp.mesh.lookAt(rp.targetPos.x, rp.mesh.position.y, rp.targetPos.z);
      rp.animPhase += 0.22;
    }

    const swing = isMoving ? Math.sin(rp.animPhase) * 0.65 : 0;
    rp.leftLegPivot.rotation.x = THREE.MathUtils.lerp(rp.leftLegPivot.rotation.x, swing, 0.25);
    rp.rightLegPivot.rotation.x = THREE.MathUtils.lerp(rp.rightLegPivot.rotation.x, -swing, 0.25);
    rp.leftArmPivot.rotation.x = THREE.MathUtils.lerp(rp.leftArmPivot.rotation.x, -swing * 0.85, 0.25);
    rp.rightArmPivot.rotation.x = THREE.MathUtils.lerp(rp.rightArmPivot.rotation.x, swing * 0.85, 0.25);

    if (rp.pet && rp.pet.mesh) {
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(rp.mesh.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(rp.mesh.quaternion);
      const desiredPet = rp.mesh.position.clone()
        .addScaledVector(forward, -1.05)
        .addScaledVector(right, 0.75);
      desiredPet.y = rp.mesh.position.y;
      rp.pet.mesh.position.lerp(desiredPet, 0.1);
    }
  });
}

// 輔助函式：將任意 (x, z) 吸附到最近的可行走平台或橋樑區域內
function clampToWalkableZone(x, z) {
  let bestX = x;
  let bestZ = z;
  let minDistSq = Infinity;

  walkableZones.forEach(zone => {
    const cx = Math.max(zone.minX, Math.min(zone.maxX, x));
    const cz = Math.max(zone.minZ, Math.min(zone.maxZ, z));
    const dx = x - cx;
    const dz = z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) {
      minDistSq = dSq;
      bestX = cx;
      bestZ = cz;
    }
  });

  return { x: bestX, z: bestZ, y: 2 };
}

// 輔助函式：碰撞阻擋
function resolveCollisions(x, z, playerRadius) {
  let rx = x;
  let rz = z;

  for (let i = 0; i < staticObstacles.length; i++) {
    const obs = staticObstacles[i];
    const dx = rx - obs.x;
    const dz = rz - obs.z;
    const dist = Math.hypot(dx, dz);
    const minDist = playerRadius + obs.radius;

    if (dist < minDist) {
      if (dist > 0.0001) {
        const push = (minDist - dist) / dist;
        rx += dx * push;
        rz += dz * push;
      } else {
        rx += minDist;
      }
    }
  }

  for (let i = 0; i < movingAgents.length; i++) {
    const other = movingAgents[i];
    const otherRadius = other.type === 'cyclist' ? 0.95 : 0.65;
    const dx = rx - other.mesh.position.x;
    const dz = rz - other.mesh.position.z;
    const dist = Math.hypot(dx, dz);
    const minDist = playerRadius + otherRadius;

    if (dist < minDist) {
      if (dist > 0.0001) {
        const push = (minDist - dist) / dist;
        rx += dx * push;
        rz += dz * push;
      } else {
        rx += minDist;
      }
    }
  }

  const safeLand = clampToWalkableZone(rx, rz);
  return { x: safeLand.x, z: safeLand.z, y: safeLand.y };
}

// 設定本地玩家目標座標
function setPlayerMoveTarget(worldPoint) {
  if (!playerAgent) return;

  const landPos = clampToWalkableZone(worldPoint.x, worldPoint.z);
  const safeTarget = resolveCollisions(landPos.x, landPos.z, playerAgent.radius);

  playerAgent.targetPos.set(safeTarget.x, safeTarget.y, safeTarget.z);
  playerAgent.hasTarget = true;

  if (moveTargetRing) {
    moveTargetRing.position.set(safeTarget.x, safeTarget.y + 0.04, safeTarget.z);
    moveTargetRing.visible = true;
  }
}

// 更新本地玩家角色移動、碰撞、手腳擺動、暱稱與多人位置同步
function updatePlayer(camera, renderer, onPlayerMoved) {
  const nameTagEl = document.getElementById('player-name-tag');
  if (!playerAgent) {
    if (nameTagEl) nameTagEl.style.display = 'none';
    return;
  }

  let isMoving = false;

  if (playerAgent.hasTarget) {
    const prevPos = playerAgent.mesh.position.clone();
    const toTarget = new THREE.Vector3().subVectors(playerAgent.targetPos, playerAgent.mesh.position);
    toTarget.y = 0;
    const dist = toTarget.length();

    if (dist <= playerAgent.speed) {
      const finalPos = resolveCollisions(playerAgent.targetPos.x, playerAgent.targetPos.z, playerAgent.radius);
      playerAgent.mesh.position.set(finalPos.x, finalPos.y, finalPos.z);
      playerAgent.hasTarget = false;
      if (moveTargetRing) moveTargetRing.visible = false;
    } else {
      toTarget.normalize();
      const nextX = playerAgent.mesh.position.x + toTarget.x * playerAgent.speed;
      const nextZ = playerAgent.mesh.position.z + toTarget.z * playerAgent.speed;

      const resolved = resolveCollisions(nextX, nextZ, playerAgent.radius);
      playerAgent.mesh.position.set(resolved.x, resolved.y, resolved.z);

      const actualMove = new THREE.Vector3().subVectors(playerAgent.mesh.position, prevPos);
      actualMove.y = 0;

      if (actualMove.length() > 0.004) {
        isMoving = true;
        playerAgent.mesh.lookAt(
          playerAgent.mesh.position.x + actualMove.x,
          playerAgent.mesh.position.y,
          playerAgent.mesh.position.z + actualMove.z
        );
        playerAgent.animPhase += 0.22;
      } else {
        playerAgent.hasTarget = false;
        if (moveTargetRing) moveTargetRing.visible = false;
      }
    }
  }

  if (typeof onPlayerMoved === 'function') {
    const now = performance.now();
    if ((isMoving || !playerAgent.hasTarget) && now - playerAgent.lastBroadcastTime > 80) {
      playerAgent.lastBroadcastTime = now;
      onPlayerMoved({
        x: Number(playerAgent.mesh.position.x.toFixed(2)),
        y: Number(playerAgent.mesh.position.y.toFixed(2)),
        z: Number(playerAgent.mesh.position.z.toFixed(2)),
        nickname: playerAgent.nickname,
        config: playerAgent.config
      });
    }
  }

  const targetSwing = isMoving ? Math.sin(playerAgent.animPhase) * 0.68 : 0;
  const leftLegAngle = targetSwing;
  const rightLegAngle = -leftLegAngle;
  const leftArmAngle = -leftLegAngle * 0.85;
  const rightArmAngle = -rightLegAngle * 0.85;

  playerAgent.leftLegPivot.rotation.x = THREE.MathUtils.lerp(playerAgent.leftLegPivot.rotation.x, leftLegAngle, 0.25);
  playerAgent.rightLegPivot.rotation.x = THREE.MathUtils.lerp(playerAgent.rightLegPivot.rotation.x, rightLegAngle, 0.25);
  playerAgent.leftArmPivot.rotation.x = THREE.MathUtils.lerp(playerAgent.leftArmPivot.rotation.x, leftArmAngle, 0.25);
  playerAgent.rightArmPivot.rotation.x = THREE.MathUtils.lerp(playerAgent.rightArmPivot.rotation.x, rightArmAngle, 0.25);

  if (playerAgent.pet) {
    const forwardVec = new THREE.Vector3(0, 0, 1).applyQuaternion(playerAgent.mesh.quaternion);
    const rightVec = new THREE.Vector3(1, 0, 0).applyQuaternion(playerAgent.mesh.quaternion);
    const rawPetPos = playerAgent.mesh.position.clone()
      .addScaledVector(forwardVec, -1.05)
      .addScaledVector(rightVec, 0.75);
    const safePetPos = resolveCollisions(rawPetPos.x, rawPetPos.z, 0.35);

    playerAgent.pet.mesh.position.lerp(new THREE.Vector3(safePetPos.x, safePetPos.y, safePetPos.z), 0.08);
    playerAgent.pet.mesh.lookAt(
      playerAgent.mesh.position.x + forwardVec.x * 2,
      playerAgent.pet.mesh.position.y,
      playerAgent.mesh.position.z + forwardVec.z * 2
    );

    if (isMoving) {
      playerAgent.pet.phase += 0.26;
      playerAgent.pet.legs.forEach((leg, idx) => {
        const sign = (idx % 2 === 0) ? 1 : -1;
        leg.rotation.x = Math.sin(playerAgent.pet.phase) * 0.5 * sign;
      });
    } else {
      playerAgent.pet.legs.forEach(leg => {
        leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, 0, 0.2);
      });
    }
  }

  if (nameTagEl && camera && renderer) {
    const headTopWorld = new THREE.Vector3(
      playerAgent.mesh.position.x,
      playerAgent.mesh.position.y + 1.95,
      playerAgent.mesh.position.z
    );
    headTopWorld.project(camera);

    if (headTopWorld.z < 1) {
      const screenX = (headTopWorld.x * 0.5 + 0.5) * window.innerWidth;
      const screenY = (-headTopWorld.y * 0.5 + 0.5) * window.innerHeight;
      nameTagEl.style.display = 'block';
      nameTagEl.style.left = `${screenX}px`;
      nameTagEl.style.top = `${screenY}px`;
      nameTagEl.textContent = playerAgent.nickname;
    } else {
      nameTagEl.style.display = 'none';
    }
  }
}

// --- 以下為島嶼、生物、景觀與 NPC 建立與更新函式 ---

function createGrassIsland(scene, x, y, z, radius) {
  const island = new THREE.Group();
  island.position.set(x, y, z);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.92, radius * 0.72, 1.3, 18),
    new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.9 })
  );
  base.position.y = 0.45;
  base.castShadow = true;
  base.receiveShadow = true;
  island.add(base);

  const topGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 0.94, 0.35, 18),
    new THREE.MeshStandardMaterial({ color: 0x74c69d, roughness: 0.8 })
  );
  topGrass.position.y = 1.25;
  topGrass.castShadow = true;
  topGrass.receiveShadow = true;
  island.add(topGrass);

  const houseWalls = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.6, 2.0),
    new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.7 })
  );
  houseWalls.position.set(0, 2.2, 0);
  houseWalls.castShadow = true;
  houseWalls.receiveShadow = true;
  island.add(houseWalls);

  const houseRoof = new THREE.Mesh(
    new THREE.ConeGeometry(1.9, 1.2, 4),
    new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.6 })
  );
  houseRoof.position.set(0, 3.6, 0);
  houseRoof.rotation.y = Math.PI / 4;
  houseRoof.castShadow = true;
  island.add(houseRoof);

  scene.add(island);
  registerObstacle(x, z, 1.6);

  createPolyTree(scene, x - 2.6, 1.4, z - 1.8, 'purple');
  createPolyTree(scene, x + 2.7, 1.4, z + 1.8, 'green');
  createMushroomCluster(scene, x + 2.0, 1.4, z - 2.2);
}

function createSandIsland(scene, x, y, z, radius) {
  const island = new THREE.Group();
  island.position.set(x, y, z);

  const sandMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 0.82, 1.5, 6),
    new THREE.MeshStandardMaterial({ color: 0xf4d58d, roughness: 0.85 })
  );
  sandMesh.position.y = 0.55;
  sandMesh.castShadow = true;
  sandMesh.receiveShadow = true;
  island.add(sandMesh);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 1.5, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x48cae4, roughness: 0.6 })
  );
  cabin.position.set(0.8, 2.05, -0.5);
  cabin.castShadow = true;
  island.add(cabin);

  const cabinRoof = new THREE.Mesh(
    new THREE.ConeGeometry(1.75, 1.0, 4),
    new THREE.MeshStandardMaterial({ color: 0xffca3a, roughness: 0.5 })
  );
  cabinRoof.position.set(0.8, 3.3, -0.5);
  cabinRoof.rotation.y = Math.PI / 4;
  cabinRoof.castShadow = true;
  island.add(cabinRoof);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 2.5, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff })
  );
  pole.position.set(-1.8, 2.4, 1.0);
  pole.castShadow = true;
  island.add(pole);

  const umbrella = new THREE.Mesh(
    new THREE.ConeGeometry(2.0, 1.0, 12),
    new THREE.MeshStandardMaterial({ color: 0xff595e, roughness: 0.5 })
  );
  umbrella.position.set(-1.8, 3.6, 1.0);
  umbrella.castShadow = true;
  island.add(umbrella);

  scene.add(island);
  registerObstacle(x + 0.8, z - 0.5, 1.5);
}

function createRockIsland(scene, x, y, z, radius) {
  const island = new THREE.Group();
  island.position.set(x, y, z);

  const rockBase = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.88, radius, 1.8, 7),
    new THREE.MeshStandardMaterial({ color: 0x6c757d, flatShading: true, roughness: 0.9 })
  );
  rockBase.position.y = 0.6;
  rockBase.castShadow = true;
  rockBase.receiveShadow = true;
  island.add(rockBase);

  const mossTop = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.78, radius * 0.88, 0.3, 7),
    new THREE.MeshStandardMaterial({ color: 0x52b788, flatShading: true })
  );
  mossTop.position.y = 1.6;
  mossTop.receiveShadow = true;
  island.add(mossTop);

  scene.add(island);
  createPolyTree(scene, x, 1.7, z, 'green');
}

function createFlyingBird(scene, center, orbitRadius, speed, color) {
  const birdGroup = new THREE.Group();
  birdGroup.position.copy(center);

  const body = createCapsuleMesh(0.14, 0.24, new THREE.MeshStandardMaterial({ color: color }), false, false);
  body.rotation.x = Math.PI / 2;
  birdGroup.add(body);

  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.12, 0.05, 0);
  const leftWing = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.04, 0.22),
    new THREE.MeshStandardMaterial({ color: color })
  );
  leftWing.position.set(-0.22, 0, 0);
  leftWingPivot.add(leftWing);
  birdGroup.add(leftWingPivot);

  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.12, 0.05, 0);
  const rightWing = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.04, 0.22),
    new THREE.MeshStandardMaterial({ color: color })
  );
  rightWing.position.set(0.22, 0, 0);
  rightWingPivot.add(rightWing);
  birdGroup.add(rightWingPivot);

  scene.add(birdGroup);

  roamingCreatures.push({
    type: 'bird',
    mesh: birdGroup,
    center: center.clone(),
    orbitRadius: orbitRadius,
    angle: Math.random() * Math.PI * 2,
    speed: speed,
    leftWing: leftWingPivot,
    rightWing: rightWingPivot,
    flapPhase: Math.random() * Math.PI * 2
  });
}

function createFlyingButterfly(scene, center, orbitRadius, speed, wingColor) {
  const bGroup = new THREE.Group();
  bGroup.position.copy(center);

  const wingMat = new THREE.MeshStandardMaterial({
    color: wingColor,
    side: THREE.DoubleSide
  });

  const leftWingPivot = new THREE.Group();
  const lWing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.24), wingMat);
  lWing.position.x = -0.11;
  leftWingPivot.add(lWing);
  bGroup.add(leftWingPivot);

  const rightWingPivot = new THREE.Group();
  const rWing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.24), wingMat);
  rWing.position.x = 0.11;
  rightWingPivot.add(rWing);
  bGroup.add(rightWingPivot);

  scene.add(bGroup);

  roamingCreatures.push({
    type: 'butterfly',
    mesh: bGroup,
    center: center.clone(),
    orbitRadius: orbitRadius,
    angle: Math.random() * Math.PI * 2,
    speed: speed,
    leftWing: leftWingPivot,
    rightWing: rightWingPivot,
    flapPhase: Math.random() * Math.PI * 2
  });
}

function createSwimmingDuck(scene, waypoints, speed, duckColor) {
  const duckGroup = new THREE.Group();
  duckGroup.position.copy(waypoints[0]);

  const duckMat = new THREE.MeshStandardMaterial({ color: duckColor, roughness: 0.5 });

  const body = createCapsuleMesh(0.22, 0.32, duckMat, true, false);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.22, 0);
  duckGroup.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), duckMat);
  head.position.set(0, 0.48, 0.22);
  head.castShadow = true;
  duckGroup.add(head);

  const beak = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.07, 0.16),
    new THREE.MeshStandardMaterial({ color: 0xf77f00 })
  );
  beak.position.set(0, 0.45, 0.40);
  duckGroup.add(beak);

  scene.add(duckGroup);

  roamingCreatures.push({
    type: 'duck',
    mesh: duckGroup,
    waypoints: waypoints,
    currentTargetIndex: 1,
    direction: 1,
    speed: speed,
    swimPhase: Math.random() * Math.PI * 2
  });
}

function createWavingFlag(scene, x, y, z, flagColor) {
  const flagGroup = new THREE.Group();
  flagGroup.position.set(x, y, z);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xadb5bd })
  );
  pole.position.y = 1.1;
  pole.castShadow = true;
  flagGroup.add(pole);

  const clothPivot = new THREE.Group();
  clothPivot.position.set(0, 1.9, 0);

  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.5, 0.04),
    new THREE.MeshStandardMaterial({ color: flagColor, roughness: 0.6 })
  );
  cloth.position.set(0.45, 0, 0);
  cloth.castShadow = true;
  clothPivot.add(cloth);

  flagGroup.add(clothPivot);
  scene.add(flagGroup);

  animatedProps.push({
    type: 'flag',
    mesh: clothPivot,
    phase: Math.random() * Math.PI * 2
  });
}

function createMiniPinwheel(scene, x, y, z) {
  const pinGroup = new THREE.Group();
  pinGroup.position.set(x, y, z);

  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x8d6e63 })
  );
  stick.position.y = 0.8;
  stick.castShadow = true;
  pinGroup.add(stick);

  const spinner = new THREE.Group();
  spinner.position.set(0, 1.55, 0.08);

  const colors = [0xff595e, 0xffca3a, 0x1982c4, 0x8ac926];
  for (let i = 0; i < 4; i++) {
    const petal = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.55, 0.03),
      new THREE.MeshStandardMaterial({ color: colors[i] })
    );
    const holder = new THREE.Group();
    holder.rotation.z = (i * Math.PI) / 2;
    petal.position.y = 0.28;
    holder.add(petal);
    spinner.add(holder);
  }

  pinGroup.add(spinner);
  scene.add(pinGroup);
  registerObstacle(x, z, 0.45);

  animatedProps.push({
    type: 'windmill',
    mesh: spinner,
    speed: 0.05
  });
}

function createFountain(scene, x, y, z) {
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(x, y, z);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xced4da, roughness: 0.7 });
  const poolWaterMat = new THREE.MeshStandardMaterial({
    color: 0x48cae4,
    roughness: 0.15,
    metalness: 0.1
  });

  const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.28, 12, 28), stoneMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = 0.25;
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  fountainGroup.add(rimMesh);

  const baseDisk = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.7, 0.2, 24), stoneMat);
  baseDisk.position.y = 0.1;
  baseDisk.receiveShadow = true;
  fountainGroup.add(baseDisk);

  const waterDisk = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.45, 0.32, 24), poolWaterMat);
  waterDisk.position.y = 0.18;
  waterDisk.receiveShadow = true;
  fountainGroup.add(waterDisk);

  const centerPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 1.3, 14), stoneMat);
  centerPillar.position.y = 0.75;
  centerPillar.castShadow = true;
  fountainGroup.add(centerPillar);

  const midBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.5, 0.25, 18), stoneMat);
  midBowl.position.y = 1.35;
  midBowl.castShadow = true;
  fountainGroup.add(midBowl);

  const nozzle = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), stoneMat);
  nozzle.position.y = 1.65;
  nozzle.castShadow = true;
  fountainGroup.add(nozzle);

  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide
  });
  const rippleRing = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.55, 24), rippleMat);
  rippleRing.rotation.x = -Math.PI / 2;
  rippleRing.position.y = 0.36;
  fountainGroup.add(rippleRing);

  animatedProps.push({
    type: 'ripple',
    mesh: rippleRing,
    material: rippleMat,
    phase: 0
  });

  scene.add(fountainGroup);
  registerObstacle(x, z, 2.85);

  const dropGeo = new THREE.SphereGeometry(0.08, 8, 8);
  const dropMat = new THREE.MeshStandardMaterial({
    color: 0xcaf0f8,
    emissive: 0x90e0ef,
    emissiveIntensity: 0.3,
    roughness: 0.1
  });

  const origin = new THREE.Vector3(x, y + 1.75, z);

  for (let i = 0; i < 45; i++) {
    const drop = new THREE.Mesh(dropGeo, dropMat);
    const angle = Math.random() * Math.PI * 2;
    const speedOut = 0.02 + Math.random() * 0.025;
    const speedUp = 0.09 + Math.random() * 0.04;

    drop.position.copy(origin);
    scene.add(drop);

    fountainParticles.push({
      mesh: drop,
      origin: origin.clone(),
      poolSurfaceY: y + 0.35,
      vx: Math.cos(angle) * speedOut,
      vy: speedUp,
      vz: Math.sin(angle) * speedOut
    });
  }
}

function createWindmillTower(scene, x, y, z) {
  const millGroup = new THREE.Group();
  millGroup.position.set(x, y, z);
  millGroup.rotation.y = Math.PI / 4;

  const towerMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.7 });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 3.4, 12), towerMat);
  tower.position.y = 1.7;
  tower.castShadow = true;
  tower.receiveShadow = true;
  millGroup.add(tower);

  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.5 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.1, 12), roofMat);
  roof.position.y = 3.95;
  roof.castShadow = true;
  millGroup.add(roof);

  const rotorPivot = new THREE.Group();
  rotorPivot.position.set(0, 3.1, 0.75);

  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), roofMat);
  rotorPivot.add(hub);

  const bladeColors = [0xffca3a, 0x1982c4, 0x8ac926, 0xff595e];
  for (let i = 0; i < 4; i++) {
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.z = (i * Math.PI) / 2;

    const stick = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.6, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x6d4c41 })
    );
    stick.position.y = 0.8;
    bladeHolder.add(stick);

    const sail = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 1.15, 0.04),
      new THREE.MeshStandardMaterial({ color: bladeColors[i], roughness: 0.5 })
    );
    sail.position.set(0.16, 0.95, 0.02);
    sail.castShadow = true;
    bladeHolder.add(sail);

    rotorPivot.add(bladeHolder);
  }

  millGroup.add(rotorPivot);
  scene.add(millGroup);
  registerObstacle(x, z, 1.15);

  animatedProps.push({
    type: 'windmill',
    mesh: rotorPivot,
    speed: 0.025
  });
}

function createSignpost(scene, x, y, z, rotY) {
  const signGroup = new THREE.Group();
  signGroup.position.set(x, y, z);
  signGroup.rotation.y = rotY;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7f5539, roughness: 0.8 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.8, 8), woodMat);
  post.position.y = 0.9;
  post.castShadow = true;
  signGroup.add(post);

  const board1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.24, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xf4a261 })
  );
  board1.position.set(0.15, 1.5, 0.05);
  board1.rotation.z = 0.08;
  board1.castShadow = true;
  signGroup.add(board1);

  const board2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.22, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x2a9d8f })
  );
  board2.position.set(-0.12, 1.18, -0.05);
  board2.rotation.z = -0.06;
  board2.castShadow = true;
  signGroup.add(board2);

  scene.add(signGroup);
  registerObstacle(x, z, 0.45);
}

function createFlowerBed(scene, x, y, z) {
  const bedGroup = new THREE.Group();
  bedGroup.position.set(x, y, z);

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.25, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.8 })
  );
  box.position.y = 0.125;
  box.castShadow = true;
  box.receiveShadow = true;
  bedGroup.add(box);

  const grass = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.08, 1.0),
    new THREE.MeshStandardMaterial({ color: 0x52b788 })
  );
  grass.position.y = 0.26;
  bedGroup.add(grass);

  const flowerColors = [0xff595e, 0xffca3a, 0xff85a1, 0xffffff, 0x9b5de5];
  for (let i = 0; i < 8; i++) {
    const fx = -0.95 + (i % 4) * 0.62 + (Math.random() - 0.5) * 0.15;
    const fz = i < 4 ? -0.22 : 0.22;
    const flower = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length] })
    );
    flower.position.set(fx, 0.38, fz);
    flower.castShadow = true;
    bedGroup.add(flower);
  }

  scene.add(bedGroup);
  registerObstacle(x, z, 1.15);
}

function createMushroomCluster(scene, x, y, z) {
  const cluster = new THREE.Group();
  cluster.position.set(x, y, z);

  const stemMat = new THREE.MeshStandardMaterial({ color: 0xfff3e0 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xe63946 });

  const configs = [
    { dx: 0, dz: 0, scale: 1.0 },
    { dx: 0.45, dz: 0.25, scale: 0.7 },
    { dx: -0.35, dz: 0.3, scale: 0.55 }
  ];

  configs.forEach(c => {
    const m = new THREE.Group();
    m.position.set(c.dx, 0, c.dz);
    m.scale.setScalar(c.scale);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.4, 10), stemMat);
    stem.position.y = 0.2;
    stem.castShadow = true;
    m.add(stem);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      capMat
    );
    cap.position.y = 0.36;
    cap.castShadow = true;
    m.add(cap);

    cluster.add(m);
  });

  scene.add(cluster);
  registerObstacle(x, z, 0.65);
}

function createWaterBuoy(scene, x, y, z) {
  const buoyGroup = new THREE.Group();
  buoyGroup.position.set(x, y, z);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.55, 0.45, 14),
    new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4 })
  );
  base.position.y = 0.1;
  base.castShadow = true;
  buoyGroup.add(base);

  const mid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.45, 0.65, 12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
  );
  mid.position.y = 0.6;
  mid.castShadow = true;
  buoyGroup.add(mid);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xffbe0b,
      emissiveIntensity: 0.9
    })
  );
  beacon.position.y = 1.05;
  buoyGroup.add(beacon);

  scene.add(buoyGroup);

  animatedProps.push({
    type: 'float',
    mesh: buoyGroup,
    baseY: y,
    phase: Math.random() * Math.PI * 2
  });
}

function createToyBoat(scene, x, y, z) {
  const boatGroup = new THREE.Group();
  boatGroup.position.set(x, y, z);
  boatGroup.rotation.y = 0.4;

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.45, 2.8),
    new THREE.MeshStandardMaterial({ color: 0xbc6c25, roughness: 0.6 })
  );
  hull.position.y = 0.15;
  hull.castShadow = true;
  boatGroup.add(hull);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x6d4c41 })
  );
  mast.position.set(0, 1.3, 0);
  mast.castShadow = true;
  boatGroup.add(mast);

  const sail = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 1.4, 1.2),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })
  );
  sail.position.set(0, 1.55, -0.35);
  sail.castShadow = true;
  boatGroup.add(sail);

  scene.add(boatGroup);

  animatedProps.push({
    type: 'float',
    mesh: boatGroup,
    baseY: y,
    phase: 1.2
  });
}

function createCuteWalker(scene, waypoints, speed, cfg) {
  const built = buildCharacterMesh(cfg);
  const group = built.group;
  group.position.copy(waypoints[0]);
  scene.add(group);

  let petAgent = null;
  if (cfg.hasPet) {
    petAgent = createCutePet(scene, waypoints[0], cfg.petColor);
  }

  return {
    mesh: group,
    waypoints: waypoints,
    currentTargetIndex: 1,
    direction: 1,
    speed: speed,
    type: 'walker',
    leftArmPivot: built.leftArmPivot,
    rightArmPivot: built.rightArmPivot,
    leftLegPivot: built.leftLegPivot,
    rightLegPivot: built.rightLegPivot,
    pet: petAgent,
    animPhase: Math.random() * Math.PI * 2
  };
}

function createCutePet(scene, startPos, petColor) {
  const petGroup = new THREE.Group();
  petGroup.position.set(startPos.x + 0.8, startPos.y, startPos.z + 0.8);

  const petMat = new THREE.MeshStandardMaterial({ color: petColor, roughness: 0.7 });

  const petHead = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 12), petMat);
  petHead.position.set(0, 0.42, 0.18);
  petHead.castShadow = true;
  petGroup.add(petHead);

  const petBody = createCapsuleMesh(0.13, 0.22, petMat, true, false);
  petBody.rotation.x = Math.PI / 2;
  petBody.position.set(0, 0.26, -0.02);
  petGroup.add(petBody);

  const legOffsets = [
    [-0.09, 0.08,  0.10],
    [ 0.09, 0.08,  0.10],
    [-0.09, 0.08, -0.12],
    [ 0.09, 0.08, -0.12]
  ];
  const petLegs = legOffsets.map(off => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 8), petMat);
    leg.position.set(off[0], off[1], off[2]);
    leg.castShadow = true;
    petGroup.add(leg);
    return leg;
  });

  scene.add(petGroup);

  return {
    mesh: petGroup,
    legs: petLegs,
    phase: 0
  };
}

function createCuteCyclist(scene, waypoints, speed, cfg) {
  const group = new THREE.Group();
  group.position.copy(waypoints[0]);

  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1d1e22, roughness: 0.8 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xadb5bd, metalness: 0.4, roughness: 0.4 });

  const frontWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 16), wheelMat);
  frontWheel.rotation.z = Math.PI / 2;
  frontWheel.position.set(0, 0.34, 0.58);
  frontWheel.castShadow = true;
  group.add(frontWheel);

  const backWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 16), wheelMat);
  backWheel.rotation.z = Math.PI / 2;
  backWheel.position.set(0, 0.34, -0.58);
  backWheel.castShadow = true;
  group.add(backWheel);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 1.15), frameMat);
  frame.position.set(0, 0.55, 0);
  frame.castShadow = true;
  group.add(frame);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.60, 10), frameMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 0.96, 0.45);
  handlebar.castShadow = true;
  group.add(handlebar);

  const dollGroup = new THREE.Group();
  dollGroup.position.set(0, 0.78, -0.12);
  group.add(dollGroup);

  const headMat = new THREE.MeshStandardMaterial({ color: 0xffe5d9, roughness: 0.6 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 16), headMat);
  head.position.set(0, 0.88, 0.08);
  head.castShadow = true;
  dollGroup.add(head);

  const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor, roughness: 0.7 });
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.365, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hair.position.set(0, 0.91, 0.06);
  hair.rotation.x = -0.12;
  hair.castShadow = true;
  dollGroup.add(hair);

  if (cfg.hasHat) {
    const hatMat = new THREE.MeshStandardMaterial({ color: cfg.hatColor, roughness: 0.5 });
    const hatTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hatMat
    );
    hatTop.position.set(0, 0.98, 0.08);
    hatTop.castShadow = true;
    dollGroup.add(hatTop);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 16), hatMat);
    brim.position.set(0, 1.00, 0.14);
    brim.castShadow = true;
    dollGroup.add(brim);
  }

  const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirtColor, roughness: 0.6 });
  const torso = createCapsuleMesh(0.21, 0.22, shirtMat, true, true);
  torso.position.set(0, 0.34, 0.02);
  torso.rotation.x = 0.22;
  dollGroup.add(torso);

  if (cfg.hasBackpack) {
    const bagMat = new THREE.MeshStandardMaterial({ color: cfg.backpackColor, roughness: 0.6 });
    const bag = createCapsuleMesh(0.15, 0.20, bagMat, true, false);
    bag.position.set(0, 0.36, -0.22);
    bag.rotation.x = 0.22;
    dollGroup.add(bag);
  }

  const leftArm = createCapsuleMesh(0.07, 0.32, shirtMat, true, false);
  leftArm.position.set(-0.26, 0.48, 0.30);
  leftArm.rotation.x = Math.PI / 2 - 0.25;
  dollGroup.add(leftArm);

  const rightArm = createCapsuleMesh(0.07, 0.32, shirtMat, true, false);
  rightArm.position.set(0.26, 0.48, 0.30);
  rightArm.rotation.x = Math.PI / 2 - 0.25;
  dollGroup.add(rightArm);

  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2b2d42, roughness: 0.7 });
  const leftLeg = createCapsuleMesh(0.08, 0.24, pantsMat, true, false);
  leftLeg.position.set(-0.14, 0.04, 0.12);
  dollGroup.add(leftLeg);

  const rightLeg = createCapsuleMesh(0.08, 0.24, pantsMat, true, false);
  rightLeg.position.set(0.14, 0.04, 0.12);
  dollGroup.add(rightLeg);

  scene.add(group);

  return {
    mesh: group,
    waypoints: waypoints,
    currentTargetIndex: 1,
    direction: 1,
    speed: speed,
    type: 'cyclist',
    leftLeg: leftLeg,
    rightLeg: rightLeg,
    frontWheel: frontWheel,
    backWheel: backWheel,
    animPhase: 0
  };
}

function createBridge(scene, x, y, z, width, depth, axis) {
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(x, y, z);

  const deckGeo = new THREE.BoxGeometry(width, 0.4, depth);
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.7 });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.y = -0.1;
  deck.castShadow = true;
  deck.receiveShadow = true;
  bridgeGroup.add(deck);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xffd100, roughness: 0.4 });

  if (axis === 'x') {
    [-depth / 2 + 0.2, depth / 2 - 0.2].forEach(zOffset => {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.15, 0.15), railMat);
      topRail.position.set(0, 1.1, zOffset);
      topRail.castShadow = true;
      bridgeGroup.add(topRail);

      const midRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.1, 0.1), railMat);
      midRail.position.set(0, 0.6, zOffset);
      midRail.castShadow = true;
      bridgeGroup.add(midRail);

      for (let px = -width / 2 + 0.5; px <= width / 2 - 0.5; px += 2.2) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8), railMat);
        post.position.set(px, 0.55, zOffset);
        post.castShadow = true;
        bridgeGroup.add(post);
      }
    });
  } else {
    [-width / 2 + 0.2, width / 2 - 0.2].forEach(xOffset => {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, depth), railMat);
      topRail.position.set(xOffset, 1.1, 0);
      topRail.castShadow = true;
      bridgeGroup.add(topRail);

      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, depth), railMat);
      midRail.position.set(xOffset, 0.6, 0);
      midRail.castShadow = true;
      bridgeGroup.add(midRail);

      for (let pz = -depth / 2 + 0.5; pz <= depth / 2 - 0.5; pz += 2.2) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8), railMat);
        post.position.set(xOffset, 0.55, pz);
        post.castShadow = true;
        bridgeGroup.add(post);
      }
    });
  }

  scene.add(bridgeGroup);
}

function createPolyTree(scene, x, y, z, colorType) {
  const treeGroup = new THREE.Group();
  treeGroup.position.set(x, y, z);

  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 2.2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.9 });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  const colors = colorType === 'purple'
    ? [0x7b2cbf, 0x9d4edd, 0x5a189a]
    : [0x2d6a4f, 0x40916c, 0x52b788];

  const leaf1 = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.4, 0),
    new THREE.MeshStandardMaterial({ color: colors[0], flatShading: true })
  );
  leaf1.position.set(0, 2.6, 0);
  leaf1.castShadow = true;
  leaf1.receiveShadow = true;
  treeGroup.add(leaf1);

  const leaf2 = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.1, 0),
    new THREE.MeshStandardMaterial({ color: colors[1], flatShading: true })
  );
  leaf2.position.set(-0.6, 3.6, 0.3);
  leaf2.castShadow = true;
  leaf2.receiveShadow = true;
  treeGroup.add(leaf2);

  const leaf3 = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.85, 0),
    new THREE.MeshStandardMaterial({ color: colors[2], flatShading: true })
  );
  leaf3.position.set(0.65, 3.3, -0.3);
  leaf3.castShadow = true;
  leaf3.receiveShadow = true;
  treeGroup.add(leaf3);

  scene.add(treeGroup);
  registerObstacle(x, z, 0.85);
}

function createBench(scene, x, y, z, rotationY) {
  const benchGroup = new THREE.Group();
  benchGroup.position.set(x, y, z);
  benchGroup.rotation.y = rotationY;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0xbc6c25, roughness: 0.7 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x2b2d42, roughness: 0.5 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 0.8), woodMat);
  seat.position.set(0, 0.55, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  benchGroup.add(seat);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 0.12), woodMat);
  backrest.position.set(0, 0.95, -0.35);
  backrest.rotation.x = -0.15;
  backrest.castShadow = true;
  backrest.receiveShadow = true;
  benchGroup.add(backrest);

  const legPositions = [
    [-1.0, 0.27,  0.3],
    [ 1.0, 0.27,  0.3],
    [-1.0, 0.27, -0.3],
    [ 1.0, 0.27, -0.3]
  ];
  legPositions.forEach(pos => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 8), metalMat);
    leg.position.set(pos[0], pos[1], pos[2]);
    leg.castShadow = true;
    benchGroup.add(leg);
  });

  scene.add(benchGroup);
  registerObstacle(x, z, 1.15);
}

function createStreetLamp(scene, x, y, z) {
  const lampGroup = new THREE.Group();
  lampGroup.position.set(x, y, z);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x343a40, roughness: 0.4 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), poleMat);
  base.position.y = 0.2;
  base.castShadow = true;
  base.receiveShadow = true;
  lampGroup.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.8, 10), poleMat);
  pole.position.y = 2.1;
  pole.castShadow = true;
  lampGroup.add(pole);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3b0,
    emissive: 0xffd166,
    emissiveIntensity: 0.8
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), bulbMat);
  bulb.position.y = 4.1;
  lampGroup.add(bulb);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.42, 0.25, 12), poleMat);
  cap.position.y = 4.45;
  cap.castShadow = true;
  lampGroup.add(cap);

  scene.add(lampGroup);
  registerObstacle(x, z, 0.55);
}

function updateAgents() {
  movingAgents.forEach(agent => {
    const target = agent.waypoints[agent.currentTargetIndex];
    const dirVector = new THREE.Vector3().subVectors(target, agent.mesh.position);
    const distance = dirVector.length();

    if (distance <= agent.speed) {
      agent.mesh.position.copy(target);
      agent.currentTargetIndex += agent.direction;

      if (agent.currentTargetIndex >= agent.waypoints.length) {
        agent.direction = -1;
        agent.currentTargetIndex = Math.max(0, agent.waypoints.length - 2);
      } else if (agent.currentTargetIndex < 0) {
        agent.direction = 1;
        agent.currentTargetIndex = Math.min(agent.waypoints.length - 1, 1);
      }
    } else {
      dirVector.normalize();
      agent.mesh.position.addScaledVector(dirVector, agent.speed);
      agent.mesh.lookAt(target);
    }

    agent.animPhase += agent.type === 'cyclist' ? 0.22 : 0.16;

    if (agent.type === 'walker') {
      const swingAngle = 0.65;
      const leftLegAngle = Math.sin(agent.animPhase) * swingAngle;
      const rightLegAngle = -leftLegAngle;
      const leftArmAngle = -leftLegAngle * 0.85;
      const rightArmAngle = -rightLegAngle * 0.85;

      agent.leftLegPivot.rotation.x = leftLegAngle;
      agent.rightLegPivot.rotation.x = rightLegAngle;
      agent.leftArmPivot.rotation.x = leftArmAngle;
      agent.rightArmPivot.rotation.x = rightArmAngle;

      if (agent.pet) {
        const backOffset = dirVector.clone().multiplyScalar(-1.1);
        const sideOffset = new THREE.Vector3(-dirVector.z, 0, dirVector.x).multiplyScalar(0.85);
        const desiredPetPos = agent.mesh.position.clone().add(backOffset).add(sideOffset);
        desiredPetPos.y = agent.mesh.position.y;

        agent.pet.mesh.position.lerp(desiredPetPos, 0.08);
        agent.pet.mesh.lookAt(
          agent.mesh.position.x + dirVector.x * 2,
          agent.pet.mesh.position.y,
          agent.mesh.position.z + dirVector.z * 2
        );

        agent.pet.phase += 0.25;
        agent.pet.legs.forEach((leg, idx) => {
          const sign = (idx % 2 === 0) ? 1 : -1;
          leg.rotation.x = Math.sin(agent.pet.phase) * 0.5 * sign;
        });
      }
    }

    if (agent.type === 'cyclist') {
      const pedalRadius = 0.14;
      agent.leftLeg.position.y = 0.06 + Math.sin(agent.animPhase) * pedalRadius;
      agent.leftLeg.position.z = 0.12 + Math.cos(agent.animPhase) * pedalRadius;
      agent.leftLeg.rotation.x = Math.cos(agent.animPhase) * 0.45;

      agent.rightLeg.position.y = 0.06 + Math.sin(agent.animPhase + Math.PI) * pedalRadius;
      agent.rightLeg.position.z = 0.12 + Math.cos(agent.animPhase + Math.PI) * pedalRadius;
      agent.rightLeg.rotation.x = Math.cos(agent.animPhase + Math.PI) * 0.45;

      agent.frontWheel.rotation.x += agent.speed * 2.2;
      agent.backWheel.rotation.x += agent.speed * 2.2;
    }
  });

  roamingCreatures.forEach(c => {
    if (c.type === 'bird' || c.type === 'butterfly') {
      c.angle += c.speed;
      const nx = c.center.x + Math.cos(c.angle) * c.orbitRadius;
      const nz = c.center.z + Math.sin(c.angle) * c.orbitRadius;
      const ny = c.center.y + Math.sin(c.angle * 2.5) * 0.45;

      const tx = nx - Math.sin(c.angle);
      const tz = nz + Math.cos(c.angle);
      c.mesh.position.set(nx, ny, nz);
      c.mesh.lookAt(tx, ny, tz);

      c.flapPhase += c.type === 'butterfly' ? 0.35 : 0.22;
      const flapAngle = Math.sin(c.flapPhase) * 0.65;
      c.leftWing.rotation.z = flapAngle;
      c.rightWing.rotation.z = -flapAngle;
    } else if (c.type === 'duck') {
      const target = c.waypoints[c.currentTargetIndex];
      const dir = new THREE.Vector3().subVectors(target, c.mesh.position);
      const dist = dir.length();

      if (dist <= c.speed) {
        c.mesh.position.copy(target);
        c.currentTargetIndex += c.direction;
        if (c.currentTargetIndex >= c.waypoints.length) {
          c.direction = -1;
          c.currentTargetIndex = Math.max(0, c.waypoints.length - 2);
        } else if (c.currentTargetIndex < 0) {
          c.direction = 1;
          c.currentTargetIndex = Math.min(c.waypoints.length - 1, 1);
        }
      } else {
        dir.normalize();
        c.mesh.position.addScaledVector(dir, c.speed);
        c.mesh.lookAt(target);
      }

      c.swimPhase += 0.12;
      c.mesh.position.y = Math.sin(c.swimPhase) * 0.04;
      c.mesh.rotation.z = Math.sin(c.swimPhase * 0.7) * 0.06;
    }
  });

  const gravity = 0.0042;
  fountainParticles.forEach(p => {
    p.mesh.position.x += p.vx;
    p.mesh.position.y += p.vy;
    p.mesh.position.z += p.vz;
    p.vy -= gravity;

    if (p.mesh.position.y <= p.poolSurfaceY && p.vy < 0) {
      p.mesh.position.copy(p.origin);
      const angle = Math.random() * Math.PI * 2;
      const speedOut = 0.02 + Math.random() * 0.025;
      p.vx = Math.cos(angle) * speedOut;
      p.vz = Math.sin(angle) * speedOut;
      p.vy = 0.09 + Math.random() * 0.04;
    }
  });

  animatedProps.forEach(prop => {
    if (prop.type === 'windmill') {
      prop.mesh.rotation.z += prop.speed;
    } else if (prop.type === 'flag') {
      prop.phase += 0.08;
      prop.mesh.rotation.y = Math.sin(prop.phase) * 0.35;
    } else if (prop.type === 'ripple') {
      prop.phase += 0.025;
      if (prop.phase > 1) prop.phase = 0;
      const scale = 1 + prop.phase * 3.2;
      prop.mesh.scale.set(scale, scale, 1);
      prop.material.opacity = (1 - prop.phase) * 0.65;
    } else if (prop.type === 'float') {
      prop.phase += 0.04;
      prop.mesh.position.y = prop.baseY + Math.sin(prop.phase) * 0.08;
      prop.mesh.rotation.z = Math.sin(prop.phase * 0.8) * 0.05;
      prop.mesh.rotation.x = Math.cos(prop.phase * 0.7) * 0.04;
    }
  });
}