// 多人連線共用伺服器位址
const SERVER_URL = 'https://cfchen58.synology.me:3443';

// 宣告全域變數以存放 Three.js 核心元件、玩家、集章點、多人連線與動態物件陣列
let scene; // 3D 場景物件
let threeCamera; // 透視攝影機物件
let renderer; // WebGL 渲染器物件
let pedestrians = []; // 存放所有 NPC 走路或騎腳踏車公仔的陣列
let walkableMeshes = []; // 存放所有可點擊與可行走的平台與橋面網格（供 Raycaster 檢測）
let walkableBounds = []; // 存放所有可行走矩形區域邊界（防止玩家走入水面）
let staticObstacles = []; // 存放所有靜態障礙物（樹、長椅、路燈、小房屋）的圓形碰撞半徑
let stampSpots = []; // 存放 5 個集章點的資料、空心/實心橘色圓圈網格與數學考題陣列
let activeStamp = null; // 紀錄目前玩家正在作答的集章點物件（null 表示目前無彈出考題）
let playerObj = null; // 存放玩家角色狀態與 3D 模型的物件
let targetMarker = null; // 存放滑鼠點擊地面時顯示的目標光圈指示器
let gameStarted = false; // 標記玩家是否已完成開局設定並按下「開始玩」

// 多人連線狀態變數
let mpConnected = false; // 標記是否已初始化 MP 連線
let mpSelfId = null; // 紀錄本機玩家在伺服器上的 ID（若 mp.js 提供）
let remotePlayers = new Map(); // 存放其他線上玩家：key 為 id，value 為 { id, data, mesh, targetPos, isMoving }
let lastMoveEmitTime = 0; // 節流用：上次呼叫 MP.move 的時間戳（毫秒）
let latestMpChat = null; // 儲存最新收到的聊天訊息（供 sketch.js 顯示）

let viewSize = 1.0; // 控制攝影機縮放的視圖倍率（由滾輪調整）
let cameraYaw = Math.PI / 4; // 攝影機水平旋轉角度（預設從右上方 45 度角俯視）
let cameraPitch = Math.PI / 4; // 攝影機垂直俯仰角度（預設 45 度往下看）
const baseDistance = 38; // 攝影機與場景中心的基礎距離

// 初始化 Three.js 3D 場景的主函式
function initThreeScene() { // 開始定義場景初始化函式
  scene = new THREE.Scene(); // 建立一個新的 Three.js 場景
  scene.background = new THREE.Color(0xd9f2ff); // 設定場景背景為清新的淡藍色天空色
  scene.fog = new THREE.FogExp2(0xd9f2ff, 0.008); // 加入淡藍色指數霧氣增加空間景深感

  const aspect = window.innerWidth / window.innerHeight; // 計算目前瀏覽器視窗的長寬比
  threeCamera = new THREE.PerspectiveCamera(45, aspect, 0.1, 1000); // 建立透視攝影機（初始視角 45 度）
  updateCameraPosition(); // 根據初始角度與距離更新攝影機位置

  renderer = new THREE.WebGLRenderer({ antialias: true }); // 建立開啟反鋸齒的 WebGL 渲染器
  renderer.setSize(window.innerWidth, window.innerHeight); // 設定渲染器畫布大小為全螢幕視窗尺寸
  renderer.setPixelRatio(window.devicePixelRatio); // 設定像素比以支援高解析度螢幕
  renderer.shadowMap.enabled = true; // 啟用渲染器的陰影貼圖功能
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; // 設定陰影類型為柔和陰影（PCFSoftShadowMap）

  // 將 Three.js 的 WebGL 畫布固定在最底層 (z-index: 1)，讓 p5.js 的透明 UI 畫布能疊加在上方
  renderer.domElement.style.position = 'fixed'; // 設定為固定定位
  renderer.domElement.style.top = '0px'; // 對齊頂部
  renderer.domElement.style.left = '0px'; // 對齊左側
  renderer.domElement.style.zIndex = '1'; // 層級設為 1（底層）
  document.body.appendChild(renderer.domElement); // 將 Three.js 畫布加入到網頁 body 中

  setupLights(); // 呼叫函式設定場景光源與陰影參數
  createWater(); // 呼叫函式建立淡藍色水面
  createPlatformsAndBridges(); // 呼叫函式建立 3 塊方形平台與黃色欄杆橋樑
  populateProps(); // 呼叫函式在平台上擺放多邊形樹、長椅、路燈與可愛小屋（並註冊碰撞半徑）
  createStampSpots(); // 呼叫函式在地圖上放置 5 個橘色集章點與數學選擇題
  createMovers(); // 呼叫函式建立多位不同造型的走路與騎腳踏車 NPC 公仔
  createTargetMarker(); // 建立點擊地面時的目標位置指示光圈
} // 結束場景初始化函式

// 初始化並連線至共用伺服器（一律使用 mp.js 與 SERVER_URL）
function initMultiplayerConnection(playerConfig) { // 開始定義多人連線初始化函式
  if (typeof MP === 'undefined') { // 確認 index.html 是否已載入 mp.js
    console.warn('MP 尚未載入，請確認 https://cfchen58.synology.me:3443/mp.js 是否可存取');
    return;
  }

  const profilePayload = {
    nickname: playerConfig.nickname,
    shirtColor: playerConfig.shirtColor,
    hairColor: playerConfig.hairColor,
    hasHat: playerConfig.hasHat,
    hasBackpack: playerConfig.hasBackpack,
    hasPet: playerConfig.hasPet,
    x: playerObj ? Number(playerObj.pos.x.toFixed(2)) : -10.5,
    z: playerObj ? Number(playerObj.pos.z.toFixed(2)) : -7.5,
    rotY: playerObj && playerObj.mesh ? Number(playerObj.mesh.rotation.y.toFixed(3)) : 0
  };

  if (!mpConnected) {
    MP.connect(SERVER_URL, profilePayload);

    MP.on('players', (playersData) => {
      syncRemotePlayersFromServer(playersData);
    });

    MP.onMessage((payload) => {
      handleMultiplayerMessage(payload);
    });

    mpConnected = true;
  } else {
    // 若玩家重新設定角色外觀，透過 MP.send 同步更新外觀給其他玩家
    MP.send({
      type: 'profile_update',
      profile: profilePayload
    });
  }

  // 同步初始位置與集章進度
  emitPlayerMove(true);
  emitStampProgress();
} // 結束多人連線初始化函式

// 解析 MP.on('players') 回傳的清單（相容物件 map 或陣列格式）
function syncRemotePlayersFromServer(playersData) { // 開始定義同步線上玩家函式
  if (!playersData || !scene) return;

  const entries = [];
  if (Array.isArray(playersData)) {
    playersData.forEach((item, idx) => {
      const id = item && (item.id || item.playerId || item.socketId || idx);
      entries.push([String(id), item]);
    });
  } else if (typeof playersData === 'object') {
    Object.keys(playersData).forEach((key) => {
      entries.push([String(key), playersData[key]]);
    });
  }

  const activeIds = new Set();

  entries.forEach(([id, pInfo]) => {
    if (!pInfo) return;

    // 辨識是否為本機自己（若伺服器帶 isSelf 或 id 與本機相符）
    if (pInfo.isSelf === true || (mpSelfId && id === mpSelfId)) {
      mpSelfId = id;
      return;
    }

    // 若本機已有玩家資料，比對暱稱與初始座標以排除自身重複模型
    if (playerObj && !mpSelfId && pInfo.nickname === playerObj.config.nickname) {
      const dx = (pInfo.x ?? 0) - playerObj.pos.x;
      const dz = (pInfo.z ?? 0) - playerObj.pos.z;
      if (Math.hypot(dx, dz) < 0.05 && pInfo.shirtColor === playerObj.config.shirtColor) {
        mpSelfId = id;
        return;
      }
    }

    activeIds.add(id);

    const nextX = typeof pInfo.x === 'number' ? pInfo.x : (pInfo.pos && pInfo.pos.x) || -10.5;
    const nextZ = typeof pInfo.z === 'number' ? pInfo.z : (pInfo.pos && pInfo.pos.z) || -7.5;
    const nextRotY = typeof pInfo.rotY === 'number' ? pInfo.rotY : 0;

    let entry = remotePlayers.get(id);
    if (!entry) {
      const mesh = createChibiCharacter({
        nickname: pInfo.nickname || `玩家 ${id.slice(0, 4)}`,
        shirtColor: pInfo.shirtColor || 0x38bdf8,
        pantsColor: 0x334155,
        hairColor: pInfo.hairColor || 0x3b2f2f,
        hasHat: Boolean(pInfo.hasHat),
        hatColor: 0xfacc15,
        hasBackpack: Boolean(pInfo.hasBackpack),
        backpackColor: 0x0ea5e9,
        hasPet: Boolean(pInfo.hasPet),
        petColor: 0xf59e0b,
        hasBike: false
      });
      mesh.position.set(nextX, 0, nextZ);
      mesh.rotation.y = nextRotY;

      entry = {
        id: id,
        info: { ...pInfo },
        mesh: mesh,
        targetPos: new THREE.Vector3(nextX, 0, nextZ),
        targetRotY: nextRotY,
        isMoving: false
      };
      remotePlayers.set(id, entry);
    } else {
      // 若外觀變更則重建模型
      const prevInfo = entry.info || {};
      const appearanceChanged =
        prevInfo.nickname !== pInfo.nickname ||
        prevInfo.shirtColor !== pInfo.shirtColor ||
        prevInfo.hairColor !== pInfo.hairColor ||
        Boolean(prevInfo.hasHat) !== Boolean(pInfo.hasHat) ||
        Boolean(prevInfo.hasBackpack) !== Boolean(pInfo.hasBackpack) ||
        Boolean(prevInfo.hasPet) !== Boolean(pInfo.hasPet);

      if (appearanceChanged) {
        const currPos = entry.mesh.position.clone();
        scene.remove(entry.mesh);
        entry.mesh = createChibiCharacter({
          nickname: pInfo.nickname || `玩家 ${id.slice(0, 4)}`,
          shirtColor: pInfo.shirtColor || 0x38bdf8,
          pantsColor: 0x334155,
          hairColor: pInfo.hairColor || 0x3b2f2f,
          hasHat: Boolean(pInfo.hasHat),
          hatColor: 0xfacc15,
          hasBackpack: Boolean(pInfo.hasBackpack),
          backpackColor: 0x0ea5e9,
          hasPet: Boolean(pInfo.hasPet),
          petColor: 0xf59e0b,
          hasBike: false
        });
        entry.mesh.position.copy(currPos);
      }

      entry.info = { ...pInfo };
      entry.targetPos.set(nextX, 0, nextZ);
      entry.targetRotY = nextRotY;
      entry.isMoving = entry.mesh.position.distanceTo(entry.targetPos) > 0.05;
    }
  });

  // 移除已離線玩家模型
  for (const [id, entry] of remotePlayers.entries()) {
    if (!activeIds.has(id)) {
      if (entry.mesh && scene) {
        scene.remove(entry.mesh);
      }
      remotePlayers.delete(id);
    }
  }
} // 結束同步線上玩家函式

// 處理 MP.onMessage 接收到的自訂訊息
function handleMultiplayerMessage(msg) { // 開始定義自訂訊息處理函式
  if (!msg) return;

  if (msg.type === 'chat' || msg.text || msg.message) {
    latestMpChat = {
      sender: msg.sender || msg.nickname || '線上玩家',
      text: msg.text || msg.message || '',
      timestamp: Date.now()
    };
  } else if (msg.type === 'profile_update' && msg.id && remotePlayers.has(String(msg.id))) {
    const targetEntry = remotePlayers.get(String(msg.id));
    if (msg.profile) {
      syncRemotePlayersFromServer({ [String(msg.id)]: { ...targetEntry.info, ...msg.profile } });
    }
  }
} // 結束自訂訊息處理函式

// 上報本機玩家移動至 MP.move
function emitPlayerMove(force = false) { // 開始定義玩家移動上報函式
  if (typeof MP === 'undefined' || !playerObj || !playerObj.mesh) return;
  const now = performance.now();
  if (!force && now - lastMoveEmitTime < 80) return; // 約 12.5 次/秒節流上報
  lastMoveEmitTime = now;

  MP.move({
    x: Number(playerObj.pos.x.toFixed(2)),
    z: Number(playerObj.pos.z.toFixed(2)),
    rotY: Number(playerObj.mesh.rotation.y.toFixed(3)),
    isMoving: Boolean(playerObj.isMoving),
    nickname: playerObj.config.nickname,
    shirtColor: playerObj.config.shirtColor,
    hairColor: playerObj.config.hairColor,
    hasHat: playerObj.config.hasHat,
    hasBackpack: playerObj.config.hasBackpack,
    hasPet: playerObj.config.hasPet
  });
} // 結束玩家移動上報函式

// 上報集章進度至 MP.progress
function emitStampProgress() { // 開始定義集章進度上報函式
  if (typeof MP === 'undefined') return;
  const info = getStampProgressInfo();
  const solvedIds = stampSpots.filter((s) => s.solved).map((s) => s.id);
  MP.progress({
    solvedCount: info.solvedCount,
    totalCount: info.totalCount,
    allCompleted: info.allCompleted,
    solvedIds: solvedIds
  });
} // 結束集章進度上報函式

// 傳送聊天訊息至 MP.chat 與 MP.send
function sendMultiplayerChat(text) { // 開始定義傳送聊天函式
  const trimmed = (text || '').trim();
  if (!trimmed || typeof MP === 'undefined') return;
  const senderName = (playerObj && playerObj.config && playerObj.config.nickname) || '小島探險家';
  MP.chat(trimmed);
  MP.send({
    type: 'chat',
    sender: senderName,
    text: trimmed
  });
  latestMpChat = {
    sender: senderName,
    text: trimmed,
    timestamp: Date.now()
  };
} // 結束傳送聊天函式

// 設定環境光與產生柔和陰影的平行光
function setupLights() { // 開始定義光源設定函式
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.65); // 建立白色環境光，提供基礎柔和照明
  scene.add(ambientLight); // 將環境光加入場景中

  const dirLight = new THREE.DirectionalLight(0xfff8e7, 0.85); // 建立微暖白色的平行光模擬陽光
  dirLight.position.set(25, 45, 25); // 設定平行光的位置在右上方高處
  dirLight.castShadow = true; // 允許此平行光投射陰影
  dirLight.shadow.mapSize.width = 2048; // 設定陰影貼圖寬度解析度為 2048
  dirLight.shadow.mapSize.height = 2048; // 設定陰影貼圖高度解析度為 2048
  dirLight.shadow.camera.near = 5; // 設定陰影攝影機的最近計算距離
  dirLight.shadow.camera.far = 120; // 設定陰影攝影機的最遠計算距離
  const d = 32; // 定義陰影正交攝影機的涵蓋範圍半徑
  dirLight.shadow.camera.left = -d; // 設定陰影範圍左邊界
  dirLight.shadow.camera.right = d; // 設定陰影範圍右邊界
  dirLight.shadow.camera.top = d; // 設定陰影範圍上邊界
  dirLight.shadow.camera.bottom = -d; // 設定陰影範圍下邊界
  dirLight.shadow.bias = -0.0005; // 設定微小的陰影偏移量以避免產生陰影痤瘡波紋
  scene.add(dirLight); // 將平行光加入場景中
} // 結束光源設定函式

// 動態產生黃黑斜條紋畫布紋理（用於平台側面）
function createHazardStripeTexture() { // 開始定義黃黑斜條紋紋理函式
  const stripeCanvas = document.createElement('canvas'); // 建立一個離屏 HTML5 canvas 元素
  stripeCanvas.width = 256; // 設定紋理畫布寬度為 256 像素
  stripeCanvas.height = 256; // 設定紋理畫布高度為 256 像素
  const ctx = stripeCanvas.getContext('2d'); // 取得 2D 繪圖上下文

  ctx.fillStyle = '#facc15'; // 設定背景填充顏色為亮黃色
  ctx.fillRect(0, 0, 256, 256); // 將整張畫布填滿亮黃色

  ctx.fillStyle = '#1f2937'; // 設定斜條紋顏色為深炭黑色
  const stripeWidth = 32; // 設定每條斜線的寬度為 32 像素
  for (let i = -256; i < 512; i += stripeWidth * 2) { // 使用迴圈繪製等距排列的斜向條紋
    ctx.beginPath(); // 開始新的繪圖路徑
    ctx.moveTo(i, 0); // 移動畫筆到頂部起點
    ctx.lineTo(i + stripeWidth, 0); // 畫線到頂部終點
    ctx.lineTo(i + stripeWidth - 256, 256); // 斜向畫線到底部右點
    ctx.lineTo(i - 256, 256); // 畫線到底部左點
    ctx.closePath(); // 封閉四邊形路徑
    ctx.fill(); // 填滿深炭黑色形成斜條紋
  } // 結束斜條紋繪製迴圈

  const texture = new THREE.CanvasTexture(stripeCanvas); // 將畫布轉換為 Three.js 紋理物件
  texture.wrapS = THREE.RepeatWrapping; // 設定水平方向紋理重複平鋪
  texture.wrapT = THREE.RepeatWrapping; // 設定垂直方向紋理重複平鋪
  texture.repeat.set(6, 1); // 設定水平重複 6 次、垂直 1 次
  return texture; // 回傳製作完成的黃黑斜條紋紋理
} // 結束黃黑斜條紋紋理函式

// 建立淡藍色水面
function createWater() { // 開始定義水面建立函式
  const waterGeo = new THREE.PlaneGeometry(300, 300); // 建立 300x300 的大型平面幾何體作為水面
  const waterMat = new THREE.MeshStandardMaterial({ // 建立標準物理材質
    color: 0x7dd3fc, // 設定水面顏色為清澈的淡藍色
    roughness: 0.25, // 設定較低的粗糙度讓水面帶有微弱反光質感
    metalness: 0.1 // 設定輕微金屬感增加水波光澤
  }); // 結束水面材質設定
  const water = new THREE.Mesh(waterGeo, waterMat); // 結合幾何體與材質建立水面網格物件
  water.rotation.x = -Math.PI / 2; // 將平面旋轉 -90 度使其水平放置
  water.position.y = -0.8; // 將水面高度設在平台底部稍低處
  water.receiveShadow = true; // 允許水面接收來自平台與橋樑的柔和陰影
  scene.add(water); // 將水面加入場景中
} // 結束水面建立函式

// 建立 3 塊方形平台與連接平台之間的黃色欄杆橋樑，並記錄可行走區域
function createPlatformsAndBridges() { // 開始定義平台與橋樑建立函式
  const stripeTex = createHazardStripeTexture(); // 呼叫函式取得黃黑斜條紋紋理
  const sideMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6 }); // 建立平台四個側面的黃黑斜條紋材質
  const topMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 }); // 建立平台頂面的淺灰白色地面材質
  const bottomMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 }); // 建立平台底面的深灰色材質

  const platformMaterials = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat]; // 組合 6 個面的材質陣列

  const platformConfigs = [ // 開始定義 3 塊平台設定陣列
    { x: -11, z: -8, size: 12, name: '左後島（1號平台）' }, // 平台 1
    { x: 11, z: -8, size: 12, name: '右後島（2號平台）' }, // 平台 2
    { x: 11, z: 12, size: 12, name: '右前島（3號平台）' } // 平台 3
  ]; // 結束平台設定陣列

  const margin = 0.45; // 平台邊緣安全內縮距離
  platformConfigs.forEach((cfg) => { // 逐一走訪每個平台設定
    const geo = new THREE.BoxGeometry(cfg.size, 1.6, cfg.size); // 建立方形平台幾何體
    const mesh = new THREE.Mesh(geo, platformMaterials); // 套用多面材質建立平台網格
    mesh.position.set(cfg.x, -0.8, cfg.z); // 設定平台中心位置（頂面剛好位於 y = 0）
    mesh.castShadow = true; // 允許平台投射陰影到水面上
    mesh.receiveShadow = true; // 允許平台接收樹、路燈與角色的陰影
    scene.add(mesh); // 將平台加入場景中
    walkableMeshes.push(mesh); // 將平台加入可點擊射線檢測清單

    const half = cfg.size / 2 - margin; // 計算扣除邊緣安全距離後的半寬
    walkableBounds.push({ // 加入可行走區域陣列
      minX: cfg.x - half, // 最小 X 邊界
      maxX: cfg.x + half, // 最大 X 邊界
      minZ: cfg.z - half, // 最小 Z 邊界
      maxZ: cfg.z + half, // 最大 Z 邊界
      areaName: cfg.name // 區域名稱
    }); // 結束矩形邊界註冊
  }); // 結束平台迴圈

  createBridge(-5, -8, 5, -8, 10, 3.2, true, '東西向黃欄杆橋'); // 第一座橋樑
  createBridge(11, -2, 11, 6, 8, 3.2, false, '南北向黃欄杆橋'); // 第二座橋樑
} // 結束平台與橋樑建立函式

// 建立單座帶有黃色欄杆的橋樑輔助函式，並註冊橋面可行走範圍
function createBridge(x1, z1, x2, z2, length, width, isHorizontalX, areaName) { // 開始定義建橋函式
  const bridgeGroup = new THREE.Group(); // 建立橋樑群組
  const cx = (x1 + x2) / 2; // 計算橋樑中心 X 座標
  const cz = (z1 + z2) / 2; // 計算橋樑中心 Z 座標

  const deckGeo = isHorizontalX // 判斷橋樑方向以決定橋面長寬
    ? new THREE.BoxGeometry(length + 0.4, 0.3, width) // 若沿 X 軸則長度在 X 軸
    : new THREE.BoxGeometry(width, 0.3, length + 0.4); // 若沿 Z 軸則長度在 Z 軸
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 }); // 建立淺灰藍色橋面材質
  const deck = new THREE.Mesh(deckGeo, deckMat); // 建立橋面網格
  deck.position.set(cx, 0.05, cz); // 將橋面稍微高於平台頂面
  deck.castShadow = true; // 允許橋面投射陰影
  deck.receiveShadow = true; // 允許橋面接收陰影
  bridgeGroup.add(deck); // 將橋面加入橋樑群組
  walkableMeshes.push(deck); // 將橋面加入可點擊射線檢測清單

  const railPadding = 0.45; // 橋兩側欄杆內縮安全距離
  if (isHorizontalX) { // 若為水平 X 軸方向橋樑
    walkableBounds.push({ // 加入橋面可行走矩形
      minX: cx - (length / 2 + 0.6), // X 起點
      maxX: cx + (length / 2 + 0.6), // X 終點
      minZ: cz - (width / 2 - railPadding), // 橋面左側欄杆內緣
      maxZ: cz + (width / 2 - railPadding), // 橋面右側欄杆內緣
      areaName: areaName // 區域名稱
    }); // 結束水平橋面邊界註冊
  } else { // 若為垂直 Z 軸方向橋樑
    walkableBounds.push({ // 加入橋面可行走矩形
      minX: cx - (width / 2 - railPadding), // 橋面左側欄杆內緣
      maxX: cx + (width / 2 - railPadding), // 橋面右側欄杆內緣
      minZ: cz - (length / 2 + 0.6), // Z 起點
      maxZ: cz + (length / 2 + 0.6), // Z 終點
      areaName: areaName // 區域名稱
    }); // 結束垂直橋面邊界註冊
  } // 結束橋面邊界方向判斷

  const railMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }); // 建立亮黃色欄杆材質
  const postCount = 5; // 設定每側欄杆的垂直柱子數量

  for (let side of [-1, 1]) { // 迴圈處理橋樑的左右兩側
    const offset = side * (width / 2 - 0.15); // 計算欄杆距離橋樑中心線的側向偏移量

    const railGeo = isHorizontalX // 判斷方向建立扶手長條方塊
      ? new THREE.BoxGeometry(length, 0.12, 0.12) // X 軸向橫桿
      : new THREE.BoxGeometry(0.12, 0.12, length); // Z 軸向橫桿
    const topRail = new THREE.Mesh(railGeo, railMat); // 建立頂部黃色扶手網格
    topRail.position.set(isHorizontalX ? cx : cx + offset, 1.05, isHorizontalX ? cz + offset : cz); // 設定頂部扶手位置
    topRail.castShadow = true; // 允許扶手投射陰影
    bridgeGroup.add(topRail); // 將頂部扶手加入群組

    const midRail = new THREE.Mesh(railGeo, railMat); // 建立中層扶手
    midRail.position.set(isHorizontalX ? cx : cx + offset, 0.55, isHorizontalX ? cz + offset : cz); // 設定中層扶手位置
    midRail.castShadow = true; // 允許中層扶手投射陰影
    bridgeGroup.add(midRail); // 將中層扶手加入群組

    for (let i = 0; i < postCount; i++) { // 迴圈建立每根垂直支柱
      const t = (i / (postCount - 1)) - 0.5; // 計算標準化位置比例
      const posAlong = t * (length - 0.4); // 計算沿著橋樑方向的偏移座標
      const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8); // 建立八角圓柱形欄杆支柱
      const post = new THREE.Mesh(postGeo, railMat); // 建立支柱網格
      post.position.set(isHorizontalX ? cx + posAlong : cx + offset, 0.55, isHorizontalX ? cz + offset : cz + posAlong); // 設定支柱位置
      post.castShadow = true; // 允許支柱投射陰影
      bridgeGroup.add(post); // 將支柱加入橋樑群組
    } // 結束垂直支柱迴圈
  } // 結束左右兩側欄杆迴圈

  scene.add(bridgeGroup); // 將整座橋樑群組加入場景中
} // 結束建橋函式

// 建立多邊形的樹，並將樹幹加入靜態碰撞障礙物陣列
function createPolygonTree(x, z, isPurple = false, scale = 1.0) { // 開始定義多邊形樹建立函式
  const treeGroup = new THREE.Group(); // 建立樹木群組

  const trunkGeo = new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 1.6 * scale, 7); // 建立低多邊形圓柱樹幹
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }); // 建立深咖啡色樹皮材質
  const trunk = new THREE.Mesh(trunkGeo, trunkMat); // 建立樹幹網格
  trunk.position.y = 0.8 * scale; // 將樹幹底部對齊地面 y = 0
  trunk.castShadow = true; // 允許樹幹投射陰影
  trunk.receiveShadow = true; // 允許樹幹接收陰影
  treeGroup.add(trunk); // 將樹幹加入樹木群組

  const colors = isPurple // 判斷是否為紫色樹
    ? [0x9333ea, 0xa855f7, 0xc084fc] // 三種深淺不同的紫色系
    : [0x15803d, 0x22c55e, 0x4ade80]; // 三種深淺不同的綠色系

  const foliageSpecs = [ // 開始定義三顆多面體球設定
    { radius: 1.05 * scale, y: 2.0 * scale, ox: 0, oz: 0, color: colors[0] }, // 第一顆：最大主樹冠球
    { radius: 0.82 * scale, y: 2.75 * scale, ox: 0.25 * scale, oz: 0.2 * scale, color: colors[1] }, // 第二顆：中型樹冠球
    { radius: 0.62 * scale, y: 3.35 * scale, ox: -0.2 * scale, oz: -0.15 * scale, color: colors[2] } // 第三顆：最小頂部樹冠球
  ]; // 結束三顆多面體球設定

  foliageSpecs.forEach((spec) => { // 逐一建立三顆多面體球
    const icoGeo = new THREE.IcosahedronGeometry(spec.radius, 0); // 建立細分等級 0 的二十面體幾何體
    const icoMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.75, flatShading: true }); // 建立平面著色材質
    const crown = new THREE.Mesh(icoGeo, icoMat); // 建立多面體球網格
    crown.position.set(spec.ox, spec.y, spec.oz); // 設定多面體球相對位置
    crown.rotation.set(Math.random() * 2, Math.random() * 2, 0); // 隨機旋轉角度
    crown.castShadow = true; // 允許樹冠投射陰影
    crown.receiveShadow = true; // 允許樹冠接收陰影
    treeGroup.add(crown); // 將多面體球加入樹木群組
  }); // 結束樹冠迴圈

  treeGroup.position.set(x, 0, z); // 設定整棵樹在平台上的世界座標
  scene.add(treeGroup); // 將樹木群組加入場景中

  staticObstacles.push({ x: x, z: z, radius: 0.45 * scale }); // 註冊樹木圓形碰撞半徑
} // 結束多邊形樹建立函式

// 使用方塊與圓柱拼出公園長椅，並加入碰撞障礙物
function createBench(x, z, rotationY = 0) { // 開始定義長椅建立函式
  const benchGroup = new THREE.Group(); // 建立長椅群組
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 }); // 建立暖木頭色材質
  const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }); // 建立深鐵灰色椅腳材質

  const seatGeo = new THREE.BoxGeometry(1.8, 0.12, 0.65); // 建立長條方塊作為椅面
  const seat = new THREE.Mesh(seatGeo, woodMat); // 建立椅面網格
  seat.position.set(0, 0.45, 0); // 設定椅面高度
  seat.castShadow = true; // 允許椅面投射陰影
  seat.receiveShadow = true; // 允許椅面接收陰影
  benchGroup.add(seat); // 將椅面加入長椅群組

  const backGeo = new THREE.BoxGeometry(1.8, 0.5, 0.1); // 建立長條薄方塊作為椅背
  const back = new THREE.Mesh(backGeo, woodMat); // 建立椅背網格
  back.position.set(0, 0.78, -0.28); // 設定椅背位置
  back.rotation.x = -0.15; // 椅背微傾
  back.castShadow = true; // 允許椅背投射陰影
  benchGroup.add(back); // 將椅背加入長椅群組

  const legGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8); // 建立圓柱形椅腳
  const legPositions = [[-0.75, 0.225, 0.22], [0.75, 0.225, 0.22], [-0.75, 0.225, -0.22], [0.75, 0.225, -0.22]]; // 四隻腳座標
  legPositions.forEach((pos) => { // 迴圈建立四根椅腳
    const leg = new THREE.Mesh(legGeo, legMat); // 建立椅腳網格
    leg.position.set(pos[0], pos[1], pos[2]); // 設定椅腳位置
    leg.castShadow = true; // 允許椅腳投射陰影
    benchGroup.add(leg); // 將椅腳加入長椅群組
  }); // 結束椅腳迴圈

  benchGroup.position.set(x, 0, z); // 設定長椅座標
  benchGroup.rotation.y = rotationY; // 設定長椅朝向
  scene.add(benchGroup); // 將長椅加入場景中

  staticObstacles.push({ x: x, z: z, radius: 0.85 }); // 註冊長椅碰撞半徑
} // 結束長椅建立函式

// 使用圓柱、方塊與球體拼出路燈，並加入碰撞障礙物
function createStreetLamp(x, z) { // 開始定義路燈建立函式
  const lampGroup = new THREE.Group(); // 建立路燈群組
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 }); // 建立深鐵灰金屬燈柱材質

  const baseGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.25, 8); // 建立八角圓柱底座
  const base = new THREE.Mesh(baseGeo, poleMat); // 建立底座網格
  base.position.y = 0.125; // 設定底座高度
  base.castShadow = true; // 允許底座投射陰影
  lampGroup.add(base); // 將底座加入路燈群組

  const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 3.2, 8); // 建立垂直圓柱燈桿
  const pole = new THREE.Mesh(poleGeo, poleMat); // 建立燈桿網格
  pole.position.y = 1.6; // 設定燈桿中心高度
  pole.castShadow = true; // 允許燈桿投射陰影
  lampGroup.add(pole); // 將燈桿加入路燈群組

  const armGeo = new THREE.BoxGeometry(0.7, 0.08, 0.08); // 建立小方塊橫向懸臂
  const arm = new THREE.Mesh(armGeo, poleMat); // 建立懸臂網格
  arm.position.set(0.28, 3.15, 0); // 設定懸臂位置
  arm.castShadow = true; // 允許懸臂投射陰影
  lampGroup.add(arm); // 將懸臂加入路燈群組

  const bulbGeo = new THREE.SphereGeometry(0.24, 12, 12); // 建立球體燈罩
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.8, roughness: 0.2 }); // 建立發光材質
  const bulb = new THREE.Mesh(bulbGeo, bulbMat); // 建立球體燈泡網格
  bulb.position.set(0.55, 2.98, 0); // 設定燈泡位置
  lampGroup.add(bulb); // 將燈泡加入路燈群組

  lampGroup.position.set(x, 0, z); // 設定路燈座標
  scene.add(lampGroup); // 將路燈加入場景中

  staticObstacles.push({ x: x, z: z, radius: 0.35 }); // 註冊路燈底座碰撞半徑
} // 結束路燈建立函式

// 建立可愛低多邊形小房屋（方塊屋身 + 四角錐斜屋頂），並加入碰撞障礙物
function createHouse(x, z, wallColor = 0xfef3c7, roofColor = 0xef4444, rotationY = 0) { // 開始定義小房屋建立函式
  const houseGroup = new THREE.Group(); // 建立房屋群組
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.7 }); // 建立牆壁材質
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.6, flatShading: true }); // 建立斜屋頂材質
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }); // 建立木門材質
  const winMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.3 }); // 建立微發光窗戶材質

  const bodyGeo = new THREE.BoxGeometry(2.4, 1.8, 2.2); // 建立方塊屋身主體
  const body = new THREE.Mesh(bodyGeo, wallMat); // 建立屋身網格
  body.position.y = 0.9; // 將屋身底部對齊地面
  body.castShadow = true; // 允許屋身投射陰影
  body.receiveShadow = true; // 允許屋身接收陰影
  houseGroup.add(body); // 將屋身加入房屋群組

  const roofGeo = new THREE.ConeGeometry(2.05, 1.2, 4); // 建立四角錐屋頂
  const roof = new THREE.Mesh(roofGeo, roofMat); // 建立屋頂網格
  roof.position.y = 2.4; // 放置在屋身正上方
  roof.rotation.y = Math.PI / 4; // 旋轉 45 度對齊方形屋身
  roof.castShadow = true; // 允許屋頂投射陰影
  houseGroup.add(roof); // 將屋頂加入房屋群組

  const doorGeo = new THREE.BoxGeometry(0.55, 0.95, 0.1); // 建立門板幾何體
  const door = new THREE.Mesh(doorGeo, doorMat); // 建立門板網格
  door.position.set(0, 0.475, 1.11); // 貼在房屋正面牆壁上
  houseGroup.add(door); // 將木門加入房屋群組

  const winGeo = new THREE.BoxGeometry(0.42, 0.42, 0.1); // 建立窗戶幾何體
  const leftWin = new THREE.Mesh(winGeo, winMat); // 建立左窗
  leftWin.position.set(-0.68, 1.05, 1.11); // 設定左窗位置
  houseGroup.add(leftWin); // 加入左窗
  const rightWin = new THREE.Mesh(winGeo, winMat); // 建立右窗
  rightWin.position.set(0.68, 1.05, 1.11); // 設定右窗位置
  houseGroup.add(rightWin); // 加入右窗

  houseGroup.position.set(x, 0, z); // 設定小房屋座標
  houseGroup.rotation.y = rotationY; // 設定房屋朝向角度
  scene.add(houseGroup); // 將小房屋加入場景中

  staticObstacles.push({ x: x, z: z, radius: 1.55 }); // 註冊房屋碰撞半徑
} // 結束小房屋建立函式

// 在 3 塊方形平台上配置多邊形樹、長椅、路燈與可愛小房屋
function populateProps() { // 開始定義場景物件配置函式
  createHouse(-13.8, -11.2, 0xfef3c7, 0xef4444, Math.PI / 6);
  createPolygonTree(-14.5, -4.5, true, 0.95);
  createPolygonTree(-7.5, -12.0, false, 0.85);
  createBench(-10.2, -11.5, 0);
  createStreetLamp(-7.2, -5.8);

  createHouse(13.8, -11.0, 0xe0f2fe, 0x2563eb, -Math.PI / 5);
  createPolygonTree(7.5, -11.8, false, 0.95);
  createPolygonTree(14.8, -5.0, false, 1.0);
  createBench(10.0, -11.6, 0);
  createStreetLamp(7.2, -5.8);
  createStreetLamp(13.2, -3.5);

  createPolygonTree(14.5, 15.2, false, 1.15);
  createPolygonTree(7.5, 15.0, true, 1.05);
  createPolygonTree(7.2, 8.8, false, 0.85);
  createBench(14.2, 11.5, -Math.PI / 2);
  createStreetLamp(8.8, 7.5);
} // 結束場景物件配置函式

// 建立地圖上的 5 個集章點（初始為空心橘色圓圈，答對後轉為實心橘色圓圈）與數學選擇題庫
function createStampSpots() { // 開始定義集章點建立函式
  const spotConfigs = [
    {
      id: 1,
      title: '集章點 1（左後島南側）',
      x: -11.2,
      z: -4.2,
      question: '小島上有 3 棵綠樹和 2 棵紫樹，每棵樹有 3 顆樹冠球，請問總共有幾顆樹冠球？',
      options: ['12 顆', '15 顆', '18 顆', '9 顆'],
      correctIndex: 1
    },
    {
      id: 2,
      title: '集章點 2（左後島橋口）',
      x: -7.5,
      z: -8.8,
      question: '一條橋長 10 公尺，公仔每秒走 2.5 公尺，請問走完這座橋需要幾秒鐘？',
      options: ['3 秒', '4 秒', '5 秒', '6 秒'],
      correctIndex: 1
    },
    {
      id: 3,
      title: '集章點 3（右後島廣場）',
      x: 11.0,
      z: -8.0,
      question: '計算算式： 24 ÷ 3 + 7 × 2 = ？',
      options: ['30', '22', '18', '26'],
      correctIndex: 1
    },
    {
      id: 4,
      title: '集章點 4（右前島中央）',
      x: 11.0,
      z: 11.5,
      question: '一個正方形平台的邊長是 12 公尺，請問它的周長是多少公尺？',
      options: ['36 公尺', '48 公尺', '144 公尺', '24 公尺'],
      correctIndex: 1
    },
    {
      id: 5,
      title: '集章點 5（右前島南側）',
      x: 11.0,
      z: 15.2,
      question: '如果 3x + 5 = 20，請問 x 等於多少？',
      options: ['3', '4', '5', '6'],
      correctIndex: 2
    }
  ];

  const orangeMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    side: THREE.DoubleSide
  });

  spotConfigs.forEach((cfg) => {
    const spotGroup = new THREE.Group();
    spotGroup.position.set(cfg.x, 0.04, cfg.z);

    const hollowGeo = new THREE.RingGeometry(0.62, 0.85, 32);
    hollowGeo.rotateX(-Math.PI / 2);
    const hollowMesh = new THREE.Mesh(hollowGeo, orangeMat);
    spotGroup.add(hollowMesh);

    const solidGeo = new THREE.CircleGeometry(0.85, 32);
    solidGeo.rotateX(-Math.PI / 2);
    const solidMesh = new THREE.Mesh(solidGeo, orangeMat);
    solidMesh.visible = false;
    spotGroup.add(solidMesh);

    scene.add(spotGroup);

    stampSpots.push({
      ...cfg,
      group: spotGroup,
      hollowMesh: hollowMesh,
      solidMesh: solidMesh,
      solved: false,
      cooldown: false
    });
  });
} // 結束集章點建立函式

// 標記指定集章點為「已答對」，並將原本的空心橘色圓圈切換為實心橘色圓圈，同時同步集章進度至 MP.progress
function markStampAsSolved(spot) { // 開始定義集章完成處理函式
  if (!spot) return;
  spot.solved = true;
  if (spot.hollowMesh) spot.hollowMesh.visible = false;
  if (spot.solidMesh) spot.solidMesh.visible = true;
  emitStampProgress();
} // 結束集章完成處理函式

// 取得目前已完成集章的數量與是否全部完成
function getStampProgressInfo() { // 開始定義集章進度查詢函式
  const solvedCount = stampSpots.filter((s) => s.solved).length;
  const totalCount = stampSpots.length;
  return {
    solvedCount: solvedCount,
    totalCount: totalCount,
    allCompleted: totalCount > 0 && solvedCount === totalCount
  };
} // 結束集章進度查詢函式

// 建立漂浮在玩家頭頂的 3D 暱稱精靈標籤（Sprite）
function createNameTagSprite(nickname) { // 開始定義頭頂暱稱標籤函式
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(16, 10, 224, 44, 22);
  } else {
    ctx.rect(16, 10, 224, 44);
  }
  ctx.fill();

  ctx.font = 'bold 26px "Microsoft JhengHei", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nickname || '玩家', 128, 33);

  const texture = new THREE.CanvasTexture(canvas);
  const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(2.2, 0.55, 1);
  return sprite;
} // 結束頭頂暱稱標籤函式

// 建立可愛小寵物模型（陪伴在角色身旁）
function createPetMesh(petColor) { // 開始定義小寵物建立函式
  const petGroup = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: petColor, roughness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });

  const bodyGeo = new THREE.CapsuleGeometry(0.11, 0.16, 6, 10);
  bodyGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.set(0, 0.16, 0);
  body.castShadow = true;
  petGroup.add(body);

  const headGeo = new THREE.SphereGeometry(0.13, 12, 12);
  const head = new THREE.Mesh(headGeo, bodyMat);
  head.position.set(0, 0.27, 0.14);
  head.castShadow = true;
  petGroup.add(head);

  const earGeo = new THREE.SphereGeometry(0.05, 8, 8);
  const leftEar = new THREE.Mesh(earGeo, bodyMat);
  leftEar.position.set(-0.09, 0.37, 0.12);
  petGroup.add(leftEar);
  const rightEar = new THREE.Mesh(earGeo, bodyMat);
  rightEar.position.set(0.09, 0.37, 0.12);
  petGroup.add(rightEar);

  const noseGeo = new THREE.SphereGeometry(0.025, 8, 8);
  const nose = new THREE.Mesh(noseGeo, darkMat);
  nose.position.set(0, 0.26, 0.26);
  petGroup.add(nose);

  const legGeo = new THREE.CapsuleGeometry(0.03, 0.06, 4, 6);
  const legOffsets = [[-0.06, 0.07, 0.09], [0.06, 0.07, 0.09], [-0.06, 0.07, -0.09], [0.06, 0.07, -0.09]];
  legOffsets.forEach((pos) => {
    const leg = new THREE.Mesh(legGeo, bodyMat);
    leg.position.set(pos[0], pos[1], pos[2]);
    petGroup.add(leg);
  });

  return petGroup;
} // 結束小寵物建立函式

// 建立大頭可愛公仔角色
function createChibiCharacter(options) { // 開始定義可愛公仔建立函式
  const {
    nickname = '',
    shirtColor = 0xef4444,
    pantsColor = 0x334155,
    hairColor = 0x3b2f2f,
    hasHat = false,
    hatColor = 0xfacc15,
    hasBackpack = false,
    backpackColor = 0x0ea5e9,
    hasPet = false,
    petColor = 0xf59e0b,
    hasBike = false,
    bikeColor = 0xe11d48
  } = options;

  const rootGroup = new THREE.Group();
  const bodyRig = new THREE.Group();
  rootGroup.add(bodyRig);

  const headRadius = 0.36;
  const torsoRadius = 0.21;
  const torsoLength = 0.24;
  const legRadius = 0.085;
  const legLength = 0.25;
  const armRadius = 0.072;
  const armLength = 0.26;

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffedd5, roughness: 0.55 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.75 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
  const blushMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.6 });

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.38, 0);
  bodyRig.add(headGroup);

  const headGeo = new THREE.SphereGeometry(headRadius, 20, 20);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  const eyeGeo = new THREE.SphereGeometry(0.036, 10, 10);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.12, 0.02, 0.33);
  headGroup.add(leftEye);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.12, 0.02, 0.33);
  headGroup.add(rightEye);

  const blushGeo = new THREE.SphereGeometry(0.042, 10, 10);
  blushGeo.scale(1.2, 0.7, 0.5);
  const leftBlush = new THREE.Mesh(blushGeo, blushMat);
  leftBlush.position.set(-0.19, -0.04, 0.30);
  headGroup.add(leftBlush);
  const rightBlush = new THREE.Mesh(blushGeo, blushMat);
  rightBlush.position.set(0.19, -0.04, 0.30);
  headGroup.add(rightBlush);

  const hairGeo = new THREE.SphereGeometry(headRadius * 1.04, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const hairMesh = new THREE.Mesh(hairGeo, hairMat);
  hairMesh.rotation.x = -0.32;
  hairMesh.castShadow = true;
  headGroup.add(hairMesh);

  const hairBunGeo = new THREE.SphereGeometry(0.13, 12, 12);
  const hairBun = new THREE.Mesh(hairBunGeo, hairMat);
  hairBun.position.set(0, 0.28, -0.24);
  headGroup.add(hairBun);

  if (hasHat) {
    const hatGroup = new THREE.Group();
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.5 });
    const crownGeo = new THREE.CylinderGeometry(0.24, 0.29, 0.2, 16);
    const crown = new THREE.Mesh(crownGeo, hatMat);
    crown.position.y = 0.08;
    crown.castShadow = true;
    hatGroup.add(crown);

    const brimGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.03, 18);
    const brim = new THREE.Mesh(brimGeo, hatMat);
    brim.castShadow = true;
    hatGroup.add(brim);

    hatGroup.position.set(0, 0.30, -0.03);
    hatGroup.rotation.x = -0.12;
    headGroup.add(hatGroup);
  }

  if (nickname) {
    const nameSprite = createNameTagSprite(nickname);
    nameSprite.position.set(0, hasHat ? 0.85 : 0.68, 0);
    headGroup.add(nameSprite);
  }

  const torsoGeo = new THREE.CapsuleGeometry(torsoRadius, torsoLength, 8, 16);
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.position.set(0, 0.72, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyRig.add(torsoMesh);

  if (hasBackpack) {
    const packMat = new THREE.MeshStandardMaterial({ color: backpackColor, roughness: 0.6 });
    const packGeo = new THREE.CapsuleGeometry(0.15, 0.16, 6, 12);
    packGeo.scale(1.1, 1.0, 0.75);
    const backpack = new THREE.Mesh(packGeo, packMat);
    backpack.position.set(0, 0.74, -0.23);
    backpack.castShadow = true;
    bodyRig.add(backpack);
  }

  const armGeo = new THREE.CapsuleGeometry(armRadius, armLength, 6, 12);
  armGeo.translate(0, -(armLength / 2 + armRadius * 0.4), 0);

  const leftShoulderPivot = new THREE.Group();
  leftShoulderPivot.position.set(-0.26, 0.94, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, shirtMat);
  leftArmMesh.castShadow = true;
  leftShoulderPivot.add(leftArmMesh);
  bodyRig.add(leftShoulderPivot);

  const rightShoulderPivot = new THREE.Group();
  rightShoulderPivot.position.set(0.26, 0.94, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, shirtMat);
  rightArmMesh.castShadow = true;
  rightShoulderPivot.add(rightArmMesh);
  bodyRig.add(rightShoulderPivot);

  const legGeo = new THREE.CapsuleGeometry(legRadius, legLength, 6, 12);
  legGeo.translate(0, -(legLength / 2 + legRadius * 0.6), 0);

  const leftHipPivot = new THREE.Group();
  leftHipPivot.position.set(-0.11, 0.42, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
  leftLegMesh.castShadow = true;
  leftHipPivot.add(leftLegMesh);
  bodyRig.add(leftHipPivot);

  const rightHipPivot = new THREE.Group();
  rightHipPivot.position.set(0.11, 0.42, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
  rightLegMesh.castShadow = true;
  rightHipPivot.add(rightLegMesh);
  bodyRig.add(rightHipPivot);

  rootGroup.userData.bodyRig = bodyRig;
  rootGroup.userData.leftShoulder = leftShoulderPivot;
  rootGroup.userData.rightShoulder = rightShoulderPivot;
  rootGroup.userData.leftHip = leftHipPivot;
  rootGroup.userData.rightHip = rightHipPivot;

  if (hasBike) {
    bodyRig.position.set(0, 0.36, -0.05);

    const frameMat = new THREE.MeshStandardMaterial({ color: bikeColor, metalness: 0.35, roughness: 0.4 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.3 });

    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16);
    wheelGeo.rotateZ(Math.PI / 2);

    const frontWheel = new THREE.Mesh(wheelGeo, wheelMat);
    frontWheel.position.set(0, 0.32, 0.56);
    frontWheel.castShadow = true;
    rootGroup.add(frontWheel);

    const backWheel = new THREE.Mesh(wheelGeo, wheelMat);
    backWheel.position.set(0, 0.32, -0.52);
    backWheel.castShadow = true;
    rootGroup.add(backWheel);

    const frameGeo = new THREE.BoxGeometry(0.08, 0.1, 1.08);
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.set(0, 0.52, 0.02);
    frame.castShadow = true;
    rootGroup.add(frame);

    const seatPostGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.35, 8);
    const seatPost = new THREE.Mesh(seatPostGeo, metalMat);
    seatPost.position.set(0, 0.65, -0.08);
    rootGroup.add(seatPost);

    const saddleGeo = new THREE.CapsuleGeometry(0.08, 0.12, 4, 8);
    saddleGeo.rotateX(Math.PI / 2);
    const saddle = new THREE.Mesh(saddleGeo, wheelMat);
    saddle.position.set(0, 0.80, -0.08);
    rootGroup.add(saddle);

    const stemGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.62, 8);
    const stem = new THREE.Mesh(stemGeo, metalMat);
    stem.position.set(0, 0.72, 0.44);
    stem.rotation.x = -0.25;
    rootGroup.add(stem);

    const handleGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.58, 10);
    handleGeo.rotateZ(Math.PI / 2);
    const handlebar = new THREE.Mesh(handleGeo, metalMat);
    handlebar.position.set(0, 1.02, 0.37);
    handlebar.castShadow = true;
    rootGroup.add(handlebar);

    leftShoulderPivot.rotation.x = -1.15;
    leftShoulderPivot.rotation.z = -0.08;
    rightShoulderPivot.rotation.x = -1.15;
    rightShoulderPivot.rotation.z = 0.08;
  }

  if (hasPet) {
    const petMesh = createPetMesh(petColor);
    petMesh.position.set(0.58, 0, -0.35);
    rootGroup.add(petMesh);
    rootGroup.userData.petMesh = petMesh;
  }

  scene.add(rootGroup);
  return rootGroup;
} // 結束可愛公仔建立函式

// 根據 p5.js 開局設定視窗的參數建立玩家可控角色，並啟動共用伺服器多人連線
function spawnPlayer(config) { // 開始定義玩家生成函式
  if (playerObj && playerObj.mesh) {
    scene.remove(playerObj.mesh);
  }

  const playerMesh = createChibiCharacter({
    nickname: config.nickname,
    shirtColor: config.shirtColor,
    pantsColor: 0x1e293b,
    hairColor: config.hairColor,
    hasHat: config.hasHat,
    hatColor: 0xfacc15,
    hasBackpack: config.hasBackpack,
    backpackColor: 0x0ea5e9,
    hasPet: config.hasPet,
    petColor: 0xf59e0b,
    hasBike: false
  });

  const startPos = new THREE.Vector3(-10.5, 0, -7.5);
  playerMesh.position.copy(startPos);

  playerObj = {
    mesh: playerMesh,
    config: {
      nickname: config.nickname,
      shirtColor: config.shirtColor,
      hairColor: config.hairColor,
      hasHat: config.hasHat,
      hasBackpack: config.hasBackpack,
      hasPet: config.hasPet
    },
    pos: startPos.clone(),
    targetPos: startPos.clone(),
    isMoving: false,
    speed: 4.5,
    radius: 0.42
  };

  gameStarted = true;
  initMultiplayerConnection(playerObj.config);
} // 結束玩家生成函式

// 取得玩家目前所在的平台或橋樑名稱（供右上角資訊框顯示）
function getPlayerCurrentAreaName() { // 開始定義取得所在區域名稱函式
  if (!playerObj) return '尚未進入場景';
  const x = playerObj.pos.x;
  const z = playerObj.pos.z;
  for (let b of walkableBounds) {
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return b.areaName;
    }
  }
  return '平台邊緣';
} // 結束取得所在區域名稱函式

// 建立滑鼠點擊地面時的目標光圈指示器
function createTargetMarker() { // 開始定義目標指示光圈函式
  const ringGeo = new THREE.RingGeometry(0.25, 0.42, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85
  });
  targetMarker = new THREE.Mesh(ringGeo, ringMat);
  targetMarker.position.y = 0.06;
  targetMarker.visible = false;
  scene.add(targetMarker);
} // 結束目標指示光圈函式

// 檢查指定 (x, z) 座標是否位於可行走的平台或橋面上（防止走入水面）
function isPointOnWalkableSurface(x, z) { // 開始定義可行走地面檢查函式
  for (let b of walkableBounds) {
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return true;
    }
  }
  return false;
} // 結束可行走地面檢查函式

// 檢查指定 (x, z) 座標是否與靜態障礙物、動態 NPC 或其他線上玩家發生碰撞
function isCollidingWithObstacles(x, z, playerRadius) { // 開始定義障礙物碰撞檢查函式
  for (let obs of staticObstacles) {
    const dx = x - obs.x;
    const dz = z - obs.z;
    const minDist = playerRadius + obs.radius;
    if (dx * dx + dz * dz < minDist * minDist) {
      return true;
    }
  }

  for (let npc of pedestrians) {
    const npcPos = npc.mesh.position;
    const dx = x - npcPos.x;
    const dz = z - npcPos.z;
    const npcRadius = npc.isBike ? 0.65 : 0.42;
    const minDist = playerRadius + npcRadius;
    if (dx * dx + dz * dz < minDist * minDist) {
      return true;
    }
  }

  for (let entry of remotePlayers.values()) {
    if (!entry || !entry.mesh) continue;
    const rPos = entry.mesh.position;
    const dx = x - rPos.x;
    const dz = z - rPos.z;
    const minDist = playerRadius + 0.38;
    if (dx * dx + dz * dz < minDist * minDist) {
      return true;
    }
  }

  return false;
} // 結束障礙物碰撞檢查函式

// 處理玩家滑鼠左鍵點擊場景，透過射線檢測設定新移動目標點
function handleSceneClick(mouseX, mouseY) { // 開始定義場景點擊處理函式
  if (!gameStarted || !playerObj || !threeCamera || activeStamp !== null) return;

  const ndcX = (mouseX / window.innerWidth) * 2 - 1;
  const ndcY = -(mouseY / window.innerHeight) * 2 + 1;

  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), threeCamera);

  const intersects = raycaster.intersectObjects(walkableMeshes, false);

  if (intersects.length > 0) {
    const hitPoint = intersects[0].point;

    if (isPointOnWalkableSurface(hitPoint.x, hitPoint.z)) {
      playerObj.targetPos.set(hitPoint.x, 0, hitPoint.z);
      playerObj.isMoving = true;

      if (targetMarker) {
        targetMarker.position.set(hitPoint.x, 0.06, hitPoint.z);
        targetMarker.visible = true;
      }

      emitPlayerMove(true);
    }
  }
} // 結束場景點擊處理函式

// 建立多位不同外觀與行為（多點巡迴走路 / 騎腳踏車）的 NPC 可愛公仔
function createMovers() { // 開始定義 NPC 動態角色建立函式
  const walker1 = createChibiCharacter({
    shirtColor: 0xef4444, pantsColor: 0x1e3a8a, hairColor: 0x451a03,
    hasHat: true, hatColor: 0xfacc15, hasBackpack: true, backpackColor: 0x0284c7,
    hasPet: true, petColor: 0xf59e0b, hasBike: false
  });
  pedestrians.push({
    mesh: walker1, isBike: false,
    waypoints: [
      new THREE.Vector3(-12.5, 0, -9.0), new THREE.Vector3(-7.0, 0, -8.0),
      new THREE.Vector3(7.0, 0, -8.0), new THREE.Vector3(12.5, 0, -8.5),
      new THREE.Vector3(7.0, 0, -8.0), new THREE.Vector3(-7.0, 0, -8.0)
    ],
    currentIdx: 0, progress: 0, speed: 2.2
  });

  const walker2 = createChibiCharacter({
    shirtColor: 0xa855f7, pantsColor: 0x334155, hairColor: 0xfbbf24,
    hasHat: false, hasBackpack: true, backpackColor: 0xf43f5e,
    hasPet: false, hasBike: false
  });
  pedestrians.push({
    mesh: walker2, isBike: false,
    waypoints: [
      new THREE.Vector3(13.0, 0, -5.5), new THREE.Vector3(11.0, 0, -2.0),
      new THREE.Vector3(11.0, 0, 6.5), new THREE.Vector3(13.5, 0, 13.5),
      new THREE.Vector3(8.5, 0, 13.5), new THREE.Vector3(11.0, 0, 6.5), new THREE.Vector3(11.0, 0, -2.0)
    ],
    currentIdx: 0, progress: 0.2, speed: 2.0
  });

  const cyclist1 = createChibiCharacter({
    shirtColor: 0x3b82f6, pantsColor: 0x1e293b, hairColor: 0xea580c,
    hasHat: false, hasBackpack: true, backpackColor: 0xfacc15,
    hasPet: false, hasBike: true, bikeColor: 0xe11d48
  });
  pedestrians.push({
    mesh: cyclist1, isBike: true,
    waypoints: [new THREE.Vector3(-13.0, 0, -7.2), new THREE.Vector3(13.0, 0, -7.2)],
    currentIdx: 0, progress: 0.3, speed: 4.0
  });

  const cyclist2 = createChibiCharacter({
    shirtColor: 0xf59e0b, pantsColor: 0x0f172a, hairColor: 0x3b2f2f,
    hasHat: true, hatColor: 0x0284c7, hasBackpack: false,
    hasPet: false, hasBike: true, bikeColor: 0x10b981
  });
  pedestrians.push({
    mesh: cyclist2, isBike: true,
    waypoints: [new THREE.Vector3(10.2, 0, -9.0), new THREE.Vector3(10.2, 0, 14.0)],
    currentIdx: 0, progress: 0.6, speed: 4.2
  });
} // 結束 NPC 動態角色建立函式

// 紀錄上一幀的時間（用於計算精確的 deltaTime 實現等速移動）
let lastAnimTime = 0; // 上一幀時間戳（秒）

// 更新玩家移動、其他線上玩家插值動畫及所有 NPC 動畫
function updateSceneAnimation(timeSec) { // 開始定義場景動畫更新函式
  const dt = lastAnimTime === 0 ? 0.016 : Math.min(timeSec - lastAnimTime, 0.1);
  lastAnimTime = timeSec;

  // 1. 更新 NPC 路人與腳踏車動畫
  pedestrians.forEach((p, idx) => {
    const pts = p.waypoints;
    const startPt = pts[p.currentIdx];
    const endPt = pts[(p.currentIdx + 1) % pts.length];

    const segmentDist = startPt.distanceTo(endPt);
    const stepProgress = segmentDist > 0 ? (p.speed * dt) / segmentDist : 1;
    p.progress += stepProgress;

    if (p.progress >= 1.0) {
      p.progress = 0.0;
      p.currentIdx = (p.currentIdx + 1) % pts.length;
    }

    const currStart = pts[p.currentIdx];
    const currEnd = pts[(p.currentIdx + 1) % pts.length];
    p.mesh.position.lerpVectors(currStart, currEnd, p.progress);
    p.mesh.lookAt(currEnd);

    const { leftShoulder, rightShoulder, leftHip, rightHip, bodyRig, petMesh } = p.mesh.userData;

    if (p.isBike) {
      const pedalPhase = timeSec * 10 + idx;
      leftShoulder.rotation.x = -1.15 + Math.sin(pedalPhase) * 0.03;
      rightShoulder.rotation.x = -1.15 - Math.sin(pedalPhase) * 0.03;
      const pedalAngle = Math.sin(pedalPhase) * 0.55;
      leftHip.rotation.x = -0.65 + pedalAngle;
      rightHip.rotation.x = -0.65 - pedalAngle;
    } else {
      const walkPhase = timeSec * 8.5 + idx * 1.3;
      const swingAngle = Math.sin(walkPhase) * 0.65;
      leftHip.rotation.x = swingAngle;
      rightHip.rotation.x = -swingAngle;
      leftShoulder.rotation.x = -swingAngle;
      rightShoulder.rotation.x = swingAngle;
      bodyRig.position.y = Math.abs(Math.sin(walkPhase)) * 0.05;
      if (petMesh) {
        petMesh.position.y = Math.abs(Math.sin(walkPhase * 1.2)) * 0.06;
      }
    }
  });

  // 2. 更新其他線上玩家 3D 模型平滑移動與四肢擺動
  let remoteIdx = 0;
  remotePlayers.forEach((entry) => {
    if (!entry || !entry.mesh) return;
    remoteIdx += 1;

    const { leftShoulder, rightShoulder, leftHip, rightHip, bodyRig, petMesh } = entry.mesh.userData;
    const toTarget = new THREE.Vector3().subVectors(entry.targetPos, entry.mesh.position);
    toTarget.y = 0;
    const dist = toTarget.length();

    if (dist > 0.04) {
      const step = Math.min(4.8 * dt, dist);
      const dir = toTarget.clone().normalize();
      entry.mesh.position.x += dir.x * step;
      entry.mesh.position.z += dir.z * step;
      entry.mesh.lookAt(entry.mesh.position.x + dir.x, 0, entry.mesh.position.z + dir.z);

      const walkPhase = timeSec * 10.5 + remoteIdx;
      const swingAngle = Math.sin(walkPhase) * 0.65;
      leftHip.rotation.x = swingAngle;
      rightHip.rotation.x = -swingAngle;
      leftShoulder.rotation.x = -swingAngle;
      rightShoulder.rotation.x = swingAngle;
      bodyRig.position.y = Math.abs(Math.sin(walkPhase)) * 0.05;
      if (petMesh) {
        petMesh.position.y = Math.abs(Math.sin(walkPhase * 1.2)) * 0.06;
      }
    } else {
      entry.mesh.position.x = entry.targetPos.x;
      entry.mesh.position.z = entry.targetPos.z;
      leftHip.rotation.x *= 0.82;
      rightHip.rotation.x *= 0.82;
      leftShoulder.rotation.x *= 0.82;
      rightShoulder.rotation.x *= 0.82;
      bodyRig.position.y *= 0.82;
      if (petMesh) petMesh.position.y *= 0.82;
    }
  });

  // 3. 更新本機玩家移動、碰撞檢測與集章點觸發
  if (gameStarted && playerObj && playerObj.mesh) {
    const { leftShoulder, rightShoulder, leftHip, rightHip, bodyRig, petMesh } = playerObj.mesh.userData;

    if (playerObj.isMoving && activeStamp === null) {
      const toTarget = new THREE.Vector3().subVectors(playerObj.targetPos, playerObj.pos);
      toTarget.y = 0;
      const dist = toTarget.length();

      if (dist <= 0.08) {
        playerObj.isMoving = false;
        if (targetMarker) targetMarker.visible = false;
        emitPlayerMove(true);
      } else {
        const moveStep = Math.min(playerObj.speed * dt, dist);
        const dir = toTarget.clone().normalize();

        const lookTarget = new THREE.Vector3(playerObj.pos.x + dir.x, 0, playerObj.pos.z + dir.z);
        playerObj.mesh.lookAt(lookTarget);

        const nextX = playerObj.pos.x + dir.x * moveStep;
        const nextZ = playerObj.pos.z + dir.z * moveStep;

        let movedAny = false;

        if (isPointOnWalkableSurface(nextX, playerObj.pos.z) && !isCollidingWithObstacles(nextX, playerObj.pos.z, playerObj.radius)) {
          playerObj.pos.x = nextX;
          movedAny = true;
        }

        if (isPointOnWalkableSurface(playerObj.pos.x, nextZ) && !isCollidingWithObstacles(playerObj.pos.x, nextZ, playerObj.radius)) {
          playerObj.pos.z = nextZ;
          movedAny = true;
        }

        playerObj.mesh.position.copy(playerObj.pos);

        if (!movedAny) {
          playerObj.isMoving = false;
          if (targetMarker) targetMarker.visible = false;
          emitPlayerMove(true);
        } else {
          const walkPhase = timeSec * 11;
          const swingAngle = Math.sin(walkPhase) * 0.7;
          leftHip.rotation.x = swingAngle;
          rightHip.rotation.x = -swingAngle;
          leftShoulder.rotation.x = -swingAngle;
          rightShoulder.rotation.x = swingAngle;
          bodyRig.position.y = Math.abs(Math.sin(walkPhase)) * 0.06;
          if (petMesh) {
            petMesh.position.y = Math.abs(Math.sin(walkPhase * 1.2)) * 0.07;
          }
          emitPlayerMove(false);
        }
      }
    } else {
      leftHip.rotation.x *= 0.82;
      rightHip.rotation.x *= 0.82;
      leftShoulder.rotation.x *= 0.82;
      rightShoulder.rotation.x *= 0.82;
      bodyRig.position.y *= 0.82;
      if (petMesh) petMesh.position.y *= 0.82;
    }

    // 4. 檢查玩家是否走進任何尚未完成的「空心橘色集章點」範圍內（半徑 0.95 內）
    stampSpots.forEach((spot) => {
      const dx = playerObj.pos.x - spot.x;
      const dz = playerObj.pos.z - spot.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < 0.95 * 0.95) {
        if (!spot.solved && !spot.cooldown && activeStamp === null) {
          playerObj.isMoving = false;
          if (targetMarker) targetMarker.visible = false;
          emitPlayerMove(true);
          if (typeof openMathQuizModal === 'function') {
            openMathQuizModal(spot);
          }
        }
      } else if (distSq > 1.35 * 1.35) {
        spot.cooldown = false;
      }
    });
  }

  if (targetMarker && targetMarker.visible) {
    const pulse = 1 + Math.sin(timeSec * 8) * 0.15;
    targetMarker.scale.set(pulse, pulse, 1);
  }
} // 結束場景動畫更新函式

// 根據目前的旋轉角度（cameraYaw, cameraPitch）與縮放倍率（viewSize）更新透視攝影機
function updateCameraPosition() { // 開始定義攝影機位置更新函式
  if (!threeCamera) return;
  const dist = baseDistance / viewSize;
  const horizontalDist = dist * Math.cos(cameraPitch);
  threeCamera.position.x = horizontalDist * Math.sin(cameraYaw);
  threeCamera.position.y = dist * Math.sin(cameraPitch);
  threeCamera.position.z = horizontalDist * Math.cos(cameraYaw);
  threeCamera.lookAt(2, 0, 0);
} // 結束攝影機位置更新函式

// 渲染 3D 場景的畫面函式（由 sketch.js 的 draw 呼叫）
function renderThreeScene() { // 開始定義場景渲染函式
  if (renderer && scene && threeCamera) {
    renderer.render(scene, threeCamera);
  }
} // 結束場景渲染函式