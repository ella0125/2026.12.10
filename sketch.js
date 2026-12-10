// 全班共用多人伺服器位址
const SERVER_URL = 'https://cfchen58.synology.me:3443';

// 宣告 Three.js 核心變數：場景、透視攝影機、渲染器
let scene, camera, renderer;

// 遊戲是否已開始
let gameStarted = false;
let mpConnected = false;
let myPlayerId = null;
let currentPlayerConfig = null;

// 攝影機軌道控制變數
let camYaw = Math.PI / 4;
let camPitch = Math.PI / 4;
let viewSize = 55;
const targetPoint = new THREE.Vector3(-4, 2, 4);

// 滑鼠拖曳與點擊判斷變數
let isDragging = false;
let prevMouseX = 0;
let pressScreenX = 0;
let pressScreenY = 0;
let totalDragDist = 0;

// 射線投射器與平面
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -2);
const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

// 在聊天區顯示訊息
function appendChatMessage(sender, text) {
  const logEl = document.getElementById('mp-chat-log');
  if (!logEl) return;
  const line = document.createElement('div');
  line.textContent = `${sender}：${text}`;
  logEl.appendChild(line);
  logEl.scrollTop = logEl.scrollHeight;
}

// 更新連線狀態顯示
function setMpStatusText(text) {
  const statusEl = document.getElementById('mp-status');
  if (statusEl) {
    statusEl.textContent = text;
    statusEl.style.display = 'block';
  }
}

// 初始化 MP 多人連線事件（僅使用 MP 介面）
function initMultiplayer(playerConfig) {
  if (typeof MP === 'undefined' || !MP) {
    setMpStatusText('多人連線：找不到 mp.js');
    return;
  }

  MP.on('players', players => {
    syncRemotePlayers(scene, players, myPlayerId);
  });

  if (typeof MP.onMessage === 'function') {
    MP.onMessage(payload => {
      if (!payload) return;
      if (payload.type === 'chat') {
        appendChatMessage(payload.nickname || '同學', payload.text || '');
      } else if (payload.type === 'hello') {
        if (!myPlayerId && payload.id) {
          myPlayerId = payload.id;
        }
      }
    });
  }

  if (typeof MP.chat === 'function') {
    MP.chat(msg => {
      if (!msg) return;
      if (typeof msg === 'string') {
        appendChatMessage('同學', msg);
      } else {
        appendChatMessage(msg.nickname || msg.from || '同學', msg.text || msg.message || '');
      }
    });
  }

  const connectOptions = {
    nickname: playerConfig.nickname,
    config: playerConfig,
    x: 10,
    y: 2,
    z: -12
  };

  const connResult = MP.connect(SERVER_URL, connectOptions);
  if (connResult && typeof connResult.then === 'function') {
    connResult
      .then(info => {
        mpConnected = true;
        if (info && info.id) myPlayerId = info.id;
        setMpStatusText(`多人連線：已連線（${playerConfig.nickname}）`);
        if (typeof MP.progress === 'function') {
          MP.progress({ nickname: playerConfig.nickname, status: 'joined' });
        }
        if (typeof MP.send === 'function') {
          MP.send({ type: 'hello', nickname: playerConfig.nickname, config: playerConfig });
        }
      })
      .catch(() => {
        setMpStatusText('多人連線：連線失敗');
      });
  } else {
    mpConnected = true;
    setMpStatusText(`多人連線：已連線（${playerConfig.nickname}）`);
    if (typeof MP.progress === 'function') {
      MP.progress({ nickname: playerConfig.nickname, status: 'joined' });
    }
  }
}

// 綁定聊天表單送出事件
function bindChatFormEvents() {
  const formEl = document.getElementById('mp-chat-form');
  const inputEl = document.getElementById('mp-chat-input');
  if (!formEl || !inputEl) return;

  formEl.addEventListener('submit', e => {
    e.preventDefault();
    const text = inputEl.value.trim();
    if (!text) return;

    const nick = (currentPlayerConfig && currentPlayerConfig.nickname) || '我';
    appendChatMessage(nick, text);

    if (typeof MP !== 'undefined' && MP && typeof MP.send === 'function') {
      MP.send({ type: 'chat', nickname: nick, text: text });
    }
    inputEl.value = '';
  });
}

// p5.js 初始化函式
function setup() {
  noCanvas();

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd4f1f9);
  scene.fog = new THREE.FogExp2(0xd4f1f9, 0.008);

  camera = new THREE.PerspectiveCamera(45, windowWidth / windowHeight, 0.1, 1000);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(windowWidth, windowHeight);
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xfff8e7, 0.85);
  dirLight.position.set(35, 55, 25);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  const d = 45;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 150;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  buildScene(scene);
  bindStartMenuEvents();
  bindChatFormEvents();
  updateCameraPosition();
}

// 綁定開始選單按鈕
function bindStartMenuEvents() {
  const startBtn = document.getElementById('start-btn');
  const modalEl = document.getElementById('start-modal');
  const hudHintEl = document.getElementById('hud-hint');
  const chatBoxEl = document.getElementById('mp-chat-box');

  if (!startBtn) return;

  startBtn.addEventListener('click', () => {
    const nickInput = document.getElementById('cfg-nickname');
    const shirtInput = document.getElementById('cfg-shirt');
    const hairInput = document.getElementById('cfg-hair');
    const hatInput = document.getElementById('cfg-hat');
    const bagInput = document.getElementById('cfg-bag');
    const petInput = document.getElementById('cfg-pet');

    const playerConfig = {
      nickname: (nickInput && nickInput.value.trim()) ? nickInput.value.trim() : '小水手',
      shirtColor: shirtInput ? shirtInput.value : '#ff595e',
      hairColor: hairInput ? hairInput.value : '#3d2314',
      hasHat: hatInput ? hatInput.checked : true,
      hasBackpack: bagInput ? bagInput.checked : true,
      hasPet: petInput ? petInput.checked : true
    };

    currentPlayerConfig = playerConfig;
    spawnPlayer(scene, playerConfig);

    if (modalEl) modalEl.style.display = 'none';
    if (hudHintEl) hudHintEl.style.display = 'block';
    if (chatBoxEl) chatBoxEl.style.display = 'block';

    gameStarted = true;
    initMultiplayer(playerConfig);
  });
}

// p5.js 主繪圖迴圈
function draw() {
  let targetPitchDeg = map(mouseY, 0, windowHeight, 50, 20);
  targetPitchDeg = constrain(targetPitchDeg, 20, 50);
  camPitch = lerp(camPitch, radians(targetPitchDeg), 0.1);

  updateCameraPosition();
  updateAgents();
  updateRemotePlayers();

  if (gameStarted) {
    updatePlayer(camera, renderer, moveData => {
      if (typeof MP !== 'undefined' && MP && typeof MP.move === 'function') {
        MP.move(moveData);
      }
    });
  }

  renderer.render(scene, camera);
}

// 計算並更新攝影機位置
function updateCameraPosition() {
  const x = targetPoint.x + viewSize * Math.cos(camPitch) * Math.sin(camYaw);
  const y = targetPoint.y + viewSize * Math.sin(camPitch);
  const z = targetPoint.z + viewSize * Math.cos(camPitch) * Math.cos(camYaw);

  camera.position.set(x, y, z);
  camera.lookAt(targetPoint);
}

// 點擊移動
function handleSceneClickToMove(sx, sy) {
  if (!gameStarted || !camera) return;

  const ndc = new THREE.Vector2(
    (sx / windowWidth) * 2 - 1,
    -(sy / windowHeight) * 2 + 1
  );

  raycaster.setFromCamera(ndc, camera);

  const hitGround = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(groundPlane, hitGround)) {
    setPlayerMoveTarget(hitGround);
    return;
  }

  const hitWater = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(waterPlane, hitWater)) {
    setPlayerMoveTarget(hitWater);
  }
}

function mousePressed() {
  if (!gameStarted) return;
  if (mouseButton === LEFT) {
    isDragging = true;
    prevMouseX = mouseX;
    pressScreenX = mouseX;
    pressScreenY = mouseY;
    totalDragDist = 0;
  }
}

function mouseReleased() {
  if (!gameStarted) return;
  if (mouseButton === LEFT && isDragging) {
    if (totalDragDist < 6) {
      handleSceneClickToMove(mouseX, mouseY);
    }
  }
  isDragging = false;
}

function mouseDragged() {
  if (!gameStarted) return;
  if (isDragging) {
    const deltaX = mouseX - prevMouseX;
    const deltaY = mouseY - pressScreenY;
    totalDragDist += Math.hypot(mouseX - prevMouseX, 0) + (totalDragDist === 0 ? Math.abs(deltaY) : 0);
    camYaw -= deltaX * 0.008;
    prevMouseX = mouseX;
  }
}

function mouseWheel(event) {
  if (!gameStarted) return true;
  viewSize += event.delta * 0.03;
  viewSize = constrain(viewSize, 20, 110);
  return false;
}

function windowResized() {
  camera.aspect = windowWidth / windowHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(windowWidth, windowHeight);
}