// 宣告紀錄滑鼠按下與前一次座標的變數（用於區分「點擊移動」與「拖曳旋轉」）
let prevMouseX = 0; // 紀錄上一幀滑鼠的 X 座標
let prevMouseY = 0; // 紀錄上一幀滑鼠的 Y 座標
let pressMouseX = 0; // 紀錄滑鼠剛按下瞬間的 X 座標
let pressMouseY = 0; // 紀錄滑鼠剛按下瞬間的 Y 座標
let isDraggingCamera = false; // 標記本次滑鼠按下是否已進入拖曳旋轉模式

// 宣告 p5.js 開局角色設定介面控制項變數
let p5Canvas; // p5.js 透明覆蓋層 2D 畫布
let nameInput; // 玩家暱稱輸入框
let shirtPicker; // 上衣顏色選擇器
let hairPicker; // 頭髮顏色選擇器
let hatCheckbox; // 是否戴帽子勾選框
let backpackCheckbox; // 是否背背包勾選框
let petCheckbox; // 是否帶著寵物勾選框
let startButton; // 「開始玩」按鈕
let reEditButton; // 右上角資訊框內的「重新設定」小按鈕

// 宣告多人聊天輸入與送出按鈕變數
let chatInput; // 聊天訊息輸入框
let chatSendButton; // 傳送聊天按鈕

// 宣告數學選擇題彈窗控制項與答題狀態變數
let quizOptionButtons = []; // 存放 4 個選擇題選項按鈕的陣列
let quizCloseButton; // 考題視窗關閉／繼續前進按鈕
let quizFeedbackState = 'none'; // 答題回饋狀態：'none'(未作答)、'correct'(答對顯示打勾)、'wrong'(答錯顯示打叉)
let celebrationDismissed = false; // 標記玩家是否已關閉「全部答對完成訊息」慶祝視窗
let closeCelebrationBtn; // 關閉全部完成慶祝視窗的按鈕

// p5.js 的初始化設定函式（程式啟動時執行一次）
function setup() { // 開始定義 p5.js setup 函式
  p5Canvas = createCanvas(windowWidth, windowHeight); // 建立全螢幕 p5.js 畫布
  p5Canvas.position(0, 0); // 將畫布固定在視窗左上角 (0, 0)
  p5Canvas.style('z-index', '10'); // 設定層級為 10，使其疊加在 Three.js 3D 畫布上方
  p5Canvas.style('pointer-events', 'none'); // 讓畫布本身不阻擋滑鼠穿透，控制項則單獨開啟互動

  initThreeScene(); // 初始化 Three.js 3D 場景、平台、房屋、樹木、5 個集章點與 NPC 公仔
  createSetupBoxWidgets(); // 建立開局角色設定圓弧方框內的 p5.js 輸入控制項
  createChatWidgets(); // 建立左下角多人聊天控制項
  createQuizWidgets(); // 建立數學選擇題圓弧方框內的 4 個選項按鈕與關閉按鈕
} // 結束 setup 函式

// 建立左下角多人聊天輸入框與傳送按鈕
function createChatWidgets() { // 開始定義聊天控制項函式
  chatInput = createInput('');
  chatInput.attribute('placeholder', '輸入訊息與同學聊天...');
  chatInput.attribute('maxlength', '60');
  chatInput.style('font-family', '"Microsoft JhengHei", sans-serif');
  chatInput.style('font-size', '13px');
  chatInput.style('padding', '5px 10px');
  chatInput.style('border', '1.5px solid #cbd5e1');
  chatInput.style('border-radius', '8px');
  chatInput.style('outline', 'none');
  chatInput.style('z-index', '20');
  chatInput.hide();

  chatSendButton = createButton('傳送');
  chatSendButton.style('font-family', '"Microsoft JhengHei", sans-serif');
  chatSendButton.style('font-size', '13px');
  chatSendButton.style('font-weight', 'bold');
  chatSendButton.style('color', '#ffffff');
  chatSendButton.style('background', '#0284c7');
  chatSendButton.style('border', 'none');
  chatSendButton.style('border-radius', '8px');
  chatSendButton.style('cursor', 'pointer');
  chatSendButton.style('z-index', '20');
  chatSendButton.hide();
  chatSendButton.mousePressed(onSendChatClicked);
} // 結束聊天控制項函式

// 處理傳送聊天訊息
function onSendChatClicked() { // 開始定義傳送聊天處理函式
  if (!chatInput) return;
  const msgText = chatInput.value().trim();
  if (!msgText) return;
  if (typeof sendMultiplayerChat === 'function') {
    sendMultiplayerChat(msgText);
  }
  chatInput.value('');
} // 結束傳送聊天處理函式

// 建立開局設定圓弧方框內的 p5.js 表單控制項
function createSetupBoxWidgets() { // 開始定義開局控制項建立函式
  nameInput = createInput('小島探險家');
  nameInput.attribute('maxlength', '12');
  nameInput.style('font-family', '"Microsoft JhengHei", sans-serif');
  nameInput.style('font-size', '14px');
  nameInput.style('padding', '6px 10px');
  nameInput.style('border', '2px solid #cbd5e1');
  nameInput.style('border-radius', '8px');
  nameInput.style('outline', 'none');
  nameInput.style('z-index', '20');

  shirtPicker = createColorPicker('#ff6b6b');
  shirtPicker.style('border', 'none');
  shirtPicker.style('background', 'transparent');
  shirtPicker.style('cursor', 'pointer');
  shirtPicker.style('z-index', '20');

  hairPicker = createColorPicker('#3b2f2f');
  hairPicker.style('border', 'none');
  hairPicker.style('background', 'transparent');
  hairPicker.style('cursor', 'pointer');
  hairPicker.style('z-index', '20');

  hatCheckbox = createCheckbox(' 戴遮陽帽', true);
  hatCheckbox.style('font-family', '"Microsoft JhengHei", sans-serif');
  hatCheckbox.style('font-size', '14px');
  hatCheckbox.style('color', '#1e293b');
  hatCheckbox.style('cursor', 'pointer');
  hatCheckbox.style('z-index', '20');

  backpackCheckbox = createCheckbox(' 背小背包', true);
  backpackCheckbox.style('font-family', '"Microsoft JhengHei", sans-serif');
  backpackCheckbox.style('font-size', '14px');
  backpackCheckbox.style('color', '#1e293b');
  backpackCheckbox.style('cursor', 'pointer');
  backpackCheckbox.style('z-index', '20');

  petCheckbox = createCheckbox(' 帶小寵物', true);
  petCheckbox.style('font-family', '"Microsoft JhengHei", sans-serif');
  petCheckbox.style('font-size', '14px');
  petCheckbox.style('color', '#1e293b');
  petCheckbox.style('cursor', 'pointer');
  petCheckbox.style('z-index', '20');

  startButton = createButton('開始玩');
  startButton.style('font-family', '"Microsoft JhengHei", sans-serif');
  startButton.style('font-size', '16px');
  startButton.style('font-weight', 'bold');
  startButton.style('color', '#ffffff');
  startButton.style('background', '#0284c7');
  startButton.style('border', 'none');
  startButton.style('border-radius', '12px');
  startButton.style('cursor', 'pointer');
  startButton.style('box-shadow', '0 4px 10px rgba(2, 132, 199, 0.35)');
  startButton.style('z-index', '20');
  startButton.mousePressed(onStartPlayClicked);

  reEditButton = createButton('重新設定角色');
  reEditButton.style('font-family', '"Microsoft JhengHei", sans-serif');
  reEditButton.style('font-size', '12px');
  reEditButton.style('font-weight', 'bold');
  reEditButton.style('color', '#0284c7');
  reEditButton.style('background', '#e0f2fe');
  reEditButton.style('border', '1px solid #7dd3fc');
  reEditButton.style('border-radius', '8px');
  reEditButton.style('padding', '4px 10px');
  reEditButton.style('cursor', 'pointer');
  reEditButton.style('z-index', '20');
  reEditButton.hide();
  reEditButton.mousePressed(onReEditClicked);

  layoutAllWidgets();
} // 結束開局控制項建立函式

// 建立集章點數學選擇題圓弧方框的 4 個選項按鈕與關閉按鈕
function createQuizWidgets() { // 開始定義考題按鈕建立函式
  for (let i = 0; i < 4; i++) {
    const btn = createButton('');
    btn.style('font-family', '"Microsoft JhengHei", sans-serif');
    btn.style('font-size', '15px');
    btn.style('font-weight', 'bold');
    btn.style('color', '#1e293b');
    btn.style('background', '#f8fafc');
    btn.style('border', '2px solid #cbd5e1');
    btn.style('border-radius', '12px');
    btn.style('cursor', 'pointer');
    btn.style('text-align', 'left');
    btn.style('padding', '0 16px');
    btn.style('z-index', '30');
    btn.hide();
    btn.mousePressed(() => onSelectQuizOption(i));
    quizOptionButtons.push(btn);
  }

  quizCloseButton = createButton('繼續探索');
  quizCloseButton.style('font-family', '"Microsoft JhengHei", sans-serif');
  quizCloseButton.style('font-size', '14px');
  quizCloseButton.style('font-weight', 'bold');
  quizCloseButton.style('color', '#ffffff');
  quizCloseButton.style('background', '#64748b');
  quizCloseButton.style('border', 'none');
  quizCloseButton.style('border-radius', '10px');
  quizCloseButton.style('cursor', 'pointer');
  quizCloseButton.style('z-index', '30');
  quizCloseButton.hide();
  quizCloseButton.mousePressed(closeMathQuizModal);

  closeCelebrationBtn = createButton('太棒了！繼續逛逛');
  closeCelebrationBtn.style('font-family', '"Microsoft JhengHei", sans-serif');
  closeCelebrationBtn.style('font-size', '15px');
  closeCelebrationBtn.style('font-weight', 'bold');
  closeCelebrationBtn.style('color', '#ffffff');
  closeCelebrationBtn.style('background', '#f97316');
  closeCelebrationBtn.style('border', 'none');
  closeCelebrationBtn.style('border-radius', '12px');
  closeCelebrationBtn.style('cursor', 'pointer');
  closeCelebrationBtn.style('z-index', '35');
  closeCelebrationBtn.hide();
  closeCelebrationBtn.mousePressed(() => {
    celebrationDismissed = true;
    closeCelebrationBtn.hide();
  });
} // 結束考題按鈕建立函式

// 動態計算並對齊所有 UI 圓弧方框內部控制項的位置
function layoutAllWidgets() { // 開始定義控制項排版函式
  const boxW = 360;
  const boxH = 385;
  const boxX = (width - boxW) / 2;
  const boxY = (height - boxH) / 2;

  if (nameInput) { nameInput.position(boxX + 125, boxY + 74); nameInput.size(195, 24); }
  if (shirtPicker) { shirtPicker.position(boxX + 125, boxY + 124); shirtPicker.size(65, 32); }
  if (hairPicker) { hairPicker.position(boxX + 255, boxY + 124); hairPicker.size(65, 32); }
  if (hatCheckbox) hatCheckbox.position(boxX + 36, boxY + 185);
  if (backpackCheckbox) backpackCheckbox.position(boxX + 142, boxY + 185);
  if (petCheckbox) petCheckbox.position(boxX + 248, boxY + 185);
  if (startButton) { startButton.position(boxX + 36, boxY + 312); startButton.size(boxW - 72, 44); }

  if (reEditButton) {
    const hudW = 285;
    const hudX = width - hudW - 20;
    const hudY = 20;
    reEditButton.position(hudX + hudW - 110, hudY + 14);
  }

  // 左下角聊天控制項位置（方框高 92px，距底 20px）
  const chatBoxX = 20;
  const chatBoxY = height - 112;
  if (chatInput) {
    chatInput.position(chatBoxX + 14, chatBoxY + 52);
    chatInput.size(195, 28);
  }
  if (chatSendButton) {
    chatSendButton.position(chatBoxX + 218, chatBoxY + 52);
    chatSendButton.size(54, 28);
  }

  const qW = 420;
  const qH = 420;
  const qX = (width - qW) / 2;
  const qY = (height - qH) / 2;

  for (let i = 0; i < quizOptionButtons.length; i++) {
    const btn = quizOptionButtons[i];
    btn.position(qX + 32, qY + 150 + i * 48);
    btn.size(qW - 64, 40);
  }

  if (quizCloseButton) {
    quizCloseButton.position(qX + (qW - 140) / 2, qY + 362);
    quizCloseButton.size(140, 38);
  }

  if (closeCelebrationBtn) {
    const cW = 360;
    const cH = 220;
    const cX = (width - cW) / 2;
    const cY = (height - cH) / 2;
    closeCelebrationBtn.position(cX + (cW - 180) / 2, cY + 156);
    closeCelebrationBtn.size(180, 42);
  }
} // 結束所有控制項排版函式

// 開啟集章點數學選擇題圓弧方框（由 scene.js 在玩家踩到空心橘色圓圈時呼叫）
function openMathQuizModal(spot) { // 開始定義開啟考題方框函式
  activeStamp = spot;
  quizFeedbackState = 'none';
  layoutAllWidgets();

  const optionPrefixes = ['A. ', 'B. ', 'C. ', 'D. '];
  for (let i = 0; i < 4; i++) {
    const btn = quizOptionButtons[i];
    btn.html(optionPrefixes[i] + spot.options[i]);
    btn.style('background', '#f8fafc');
    btn.style('border', '2px solid #cbd5e1');
    btn.style('color', '#1e293b');
    btn.removeAttribute('disabled');
    btn.show();
  }

  quizCloseButton.html('稍後再答');
  quizCloseButton.style('background', '#64748b');
  quizCloseButton.show();
} // 結束開啟考題方框函式

// 當玩家點擊四個數學選項之一時執行判斷
function onSelectQuizOption(selectedIndex) { // 開始定義選項點擊判斷函式
  if (!activeStamp || quizFeedbackState === 'correct') return;

  if (selectedIndex === activeStamp.correctIndex) {
    quizFeedbackState = 'correct';
    markStampAsSolved(activeStamp);

    for (let i = 0; i < 4; i++) {
      const btn = quizOptionButtons[i];
      btn.attribute('disabled', '');
      if (i === selectedIndex) {
        btn.style('background', '#dcfce7');
        btn.style('border', '2px solid #16a34a');
        btn.style('color', '#15803d');
      }
    }

    quizCloseButton.html('完成集章！繼續前進');
    quizCloseButton.style('background', '#16a34a');
  } else {
    quizFeedbackState = 'wrong';
    const wrongBtn = quizOptionButtons[selectedIndex];
    wrongBtn.style('background', '#fee2e2');
    wrongBtn.style('border', '2px solid #dc2626');
    wrongBtn.style('color', '#b91c1c');
  }
} // 結束選項點擊判斷函式

// 關閉數學選擇題圓弧方框並恢復玩家自由移動
function closeMathQuizModal() { // 開始定義關閉考題方框函式
  if (activeStamp) {
    activeStamp.cooldown = true;
  }
  activeStamp = null;
  quizFeedbackState = 'none';

  for (let btn of quizOptionButtons) {
    btn.hide();
  }
  if (quizCloseButton) quizCloseButton.hide();

  const progressInfo = getStampProgressInfo();
  if (progressInfo.allCompleted && !celebrationDismissed && closeCelebrationBtn) {
    layoutAllWidgets();
    closeCelebrationBtn.show();
  }
} // 結束關閉考題方框函式

// 當玩家按下「開始玩」按鈕時執行
function onStartPlayClicked() { // 開始定義「開始玩」點擊處理函式
  const nicknameVal = nameInput.value().trim() || '小島探險家';
  const shirtVal = shirtPicker.value();
  const hairVal = hairPicker.value();
  const hatVal = hatCheckbox.checked();
  const backpackVal = backpackCheckbox.checked();
  const petVal = petCheckbox.checked();

  spawnPlayer({
    nickname: nicknameVal,
    shirtColor: shirtVal,
    hairColor: hairVal,
    hasHat: hatVal,
    hasBackpack: backpackVal,
    hasPet: petVal
  });

  nameInput.hide();
  shirtPicker.hide();
  hairPicker.hide();
  hatCheckbox.hide();
  backpackCheckbox.hide();
  petCheckbox.hide();
  startButton.hide();

  layoutAllWidgets();
  reEditButton.show();
  if (chatInput) chatInput.show();
  if (chatSendButton) chatSendButton.show();
} // 結束「開始玩」點擊處理函式

// 當玩家點擊右上角「重新設定角色」時，重新顯示開局設定圓弧方框
function onReEditClicked() { // 開始定義重新設定處理函式
  if (activeStamp !== null) closeMathQuizModal();
  gameStarted = false;
  if (playerObj) playerObj.isMoving = false;

  nameInput.show();
  shirtPicker.show();
  hairPicker.show();
  hatCheckbox.show();
  backpackCheckbox.show();
  petCheckbox.show();
  startButton.show();
  reEditButton.hide();
  if (chatInput) chatInput.hide();
  if (chatSendButton) chatSendButton.hide();
} // 結束重新設定處理函式

// p5.js 的主繪圖迴圈函式（每秒執行約 60 次）
function draw() { // 開始定義 p5.js draw 函式
  const timeSec = millis() / 1000.0;
  updateSceneAnimation(timeSec);
  renderThreeScene();

  clear();

  if (!gameStarted) {
    drawInitialSetupBox();
  } else {
    drawTopLeftStampProgressBox();
    drawTopRightPlayerInfoBox();
    drawBottomLeftMultiplayerChatBox();

    if (activeStamp !== null) {
      drawMathQuizBox();
    } else {
      const progressInfo = getStampProgressInfo();
      if (progressInfo.allCompleted && !celebrationDismissed) {
        drawAllCompletedCelebrationBox();
      }
    }
  }
} // 結束 draw 函式

// 在場景「左下角」繪製共用伺服器連線狀態與聊天訊息方框
function drawBottomLeftMultiplayerChatBox() { // 開始定義左下角多人聊天方框函式
  const boxW = 285;
  const boxH = 92;
  const boxX = 20;
  const boxY = height - boxH - 20;
  const r = 16;

  noStroke();
  fill(15, 23, 42, 40);
  rect(boxX + 3, boxY + 4, boxW, boxH, r);

  stroke(125, 211, 252, 200);
  strokeWeight(1.8);
  fill(255, 255, 255, 232);
  rect(boxX, boxY, boxW, boxH, r);

  const onlineCount = (typeof remotePlayers !== 'undefined' ? remotePlayers.size : 0) + (playerObj ? 1 : 0);

  noStroke();
  fill(15, 23, 42);
  textFont('Microsoft JhengHei');
  textAlign(LEFT, CENTER);
  textSize(12.5);
  textStyle(BOLD);
  text(`🌐 共用伺服器連線中（線上 ${onlineCount} 人）`, boxX + 14, boxY + 17);

  fill(71, 85, 105);
  textStyle(NORMAL);
  textSize(12);
  let chatPreview = '尚未收到聊天訊息';
  if (typeof latestMpChat !== 'undefined' && latestMpChat && latestMpChat.text) {
    chatPreview = `${latestMpChat.sender}：${latestMpChat.text}`;
  }
  text(chatPreview, boxX + 14, boxY + 37, boxW - 28, 18);
} // 結束左下角多人聊天方框函式

// 在場景「左上角」繪製 5 個集章點的打勾進度圓弧方框
function drawTopLeftStampProgressBox() { // 開始定義左上角集章進度方框函式
  const progressInfo = getStampProgressInfo();
  const boxW = 285;
  const boxH = 128;
  const boxX = 20;
  const boxY = 20;
  const r = 18;

  noStroke();
  fill(15, 23, 42, 45);
  rect(boxX + 3, boxY + 5, boxW, boxH, r);

  stroke(progressInfo.allCompleted ? color(249, 115, 22) : color(253, 186, 116));
  strokeWeight(2);
  fill(255, 255, 255, 236);
  rect(boxX, boxY, boxW, boxH, r);

  noStroke();
  fill(15, 23, 42);
  textFont('Microsoft JhengHei');
  textAlign(LEFT, CENTER);
  textSize(15);
  textStyle(BOLD);
  text('小島集章挑戰進度', boxX + 16, boxY + 24);

  fill(progressInfo.allCompleted ? color(22, 163, 74) : color(234, 88, 12));
  textAlign(RIGHT, CENTER);
  textSize(14);
  text(`${progressInfo.solvedCount} / ${progressInfo.totalCount}`, boxX + boxW - 16, boxY + 24);

  const startX = boxX + 40;
  const circleY = boxY + 66;
  const gap = 51;

  stampSpots.forEach((spot, idx) => {
    const cx = startX + idx * gap;

    if (spot.solved) {
      noStroke();
      fill(249, 115, 22);
      ellipse(cx, circleY, 34, 34);

      stroke(255, 255, 255);
      strokeWeight(3.2);
      noFill();
      beginShape();
      vertex(cx - 8, circleY);
      vertex(cx - 2, circleY + 6);
      vertex(cx + 9, circleY - 6);
      endShape();
    } else {
      stroke(249, 115, 22);
      strokeWeight(2.5);
      fill(255, 247, 237);
      ellipse(cx, circleY, 34, 34);

      noStroke();
      fill(234, 88, 12);
      textAlign(CENTER, CENTER);
      textSize(13);
      textStyle(BOLD);
      text(spot.id, cx, circleY + 1);
    }
  });

  noStroke();
  textAlign(CENTER, CENTER);
  textSize(12.5);
  if (progressInfo.allCompleted) {
    fill(22, 163, 74);
    textStyle(BOLD);
    text('🎉 恭喜全部答對！所有集章已完成！', boxX + boxW / 2, boxY + 106);
  } else {
    fill(100, 116, 139);
    textStyle(NORMAL);
    text('走進地圖上的空心橘色圓圈即可挑戰數學題！', boxX + boxW / 2, boxY + 106);
  }
} // 結束左上角集章進度方框函式

// 在畫面中央繪製「數學四選一考題」圓弧方框，並根據作答結果顯示打勾 ✓ 或打叉 ✗ 符號
function drawMathQuizBox() { // 開始定義數學考題方框函式
  if (!activeStamp) return;

  noStroke();
  fill(15, 23, 42, 110);
  rect(0, 0, width, height);

  const qW = 420;
  const qH = 420;
  const qX = (width - qW) / 2;
  const qY = (height - qH) / 2;
  const r = 24;

  fill(0, 0, 0, 55);
  rect(qX + 4, qY + 8, qW, qH, r);

  if (quizFeedbackState === 'correct') {
    stroke(22, 163, 74);
  } else if (quizFeedbackState === 'wrong') {
    stroke(220, 38, 38);
  } else {
    stroke(249, 115, 22);
  }
  strokeWeight(3);
  fill(255, 255, 255, 252);
  rect(qX, qY, qW, qH, r);

  noStroke();
  fill(234, 88, 12);
  textFont('Microsoft JhengHei');
  textAlign(LEFT, CENTER);
  textSize(16);
  textStyle(BOLD);
  text(`📍 ${activeStamp.title} — 數學挑戰`, qX + 28, qY + 30);

  stroke(226, 232, 240);
  strokeWeight(1.5);
  line(qX + 24, qY + 52, qX + qW - 24, qY + 52);

  noStroke();
  fill(30, 41, 59);
  textAlign(LEFT, TOP);
  textSize(15.5);
  textStyle(BOLD);
  text(activeStamp.question, qX + 32, qY + 66, qW - 64, 76);

  if (quizFeedbackState === 'correct') {
    const iconX = qX + qW - 44;
    const iconY = qY + 30;
    noStroke();
    fill(22, 163, 74);
    ellipse(iconX, iconY, 32, 32);

    stroke(255, 255, 255);
    strokeWeight(3.5);
    noFill();
    beginShape();
    vertex(iconX - 8, iconY);
    vertex(iconX - 2, iconY + 6);
    vertex(iconX + 8, iconY - 6);
    endShape();

    noStroke();
    fill(22, 163, 74);
    textAlign(CENTER, CENTER);
    textSize(13.5);
    text('✓ 答對了！地點已蓋上實心橘色印章！', qX + qW / 2, qY + 346);
  } else if (quizFeedbackState === 'wrong') {
    const iconX = qX + qW - 44;
    const iconY = qY + 30;
    noStroke();
    fill(220, 38, 38);
    ellipse(iconX, iconY, 32, 32);

    stroke(255, 255, 255);
    strokeWeight(3.5);
    line(iconX - 6, iconY - 6, iconX + 6, iconY + 6);
    line(iconX + 6, iconY - 6, iconX - 6, iconY + 6);

    noStroke();
    fill(220, 38, 38);
    textAlign(CENTER, CENTER);
    textSize(13.5);
    text('✗ 答錯囉！請再算算看其他選項！', qX + qW / 2, qY + 346);
  }
} // 結束數學考題方框函式

// 當 5 個集章點全部答對後，在畫面中央顯示「全部完成訊息」慶祝圓弧方框
function drawAllCompletedCelebrationBox() { // 開始定義全部完成慶祝方框函式
  noStroke();
  fill(15, 23, 42, 110);
  rect(0, 0, width, height);

  const cW = 360;
  const cH = 220;
  const cX = (width - cW) / 2;
  const cY = (height - cH) / 2;
  const r = 24;

  fill(0, 0, 0, 50);
  rect(cX + 4, cY + 8, cW, cH, r);

  stroke(249, 115, 22);
  strokeWeight(3);
  fill(255, 255, 255, 250);
  rect(cX, cY, cW, cH, r);

  noStroke();
  fill(22, 163, 74);
  ellipse(cX + cW / 2, cY + 46, 46, 46);
  stroke(255, 255, 255);
  strokeWeight(4);
  noFill();
  beginShape();
  vertex(cX + cW / 2 - 11, cY + 46);
  vertex(cX + cW / 2 - 3, cY + 54);
  vertex(cX + cW / 2 + 12, cY + 38);
  endShape();

  noStroke();
  fill(15, 23, 42);
  textFont('Microsoft JhengHei');
  textAlign(CENTER, CENTER);
  textSize(20);
  textStyle(BOLD);
  text('恭喜完成全部 5 個集章挑戰！', cX + cW / 2, cY + 94);

  fill(71, 85, 105);
  textSize(13.5);
  textStyle(NORMAL);
  text('所有集章點都已蓋上實心橘色印章，\n你真是太厲害了！', cX + cW / 2, cY + 128);
} // 結束全部完成慶祝方框函式

// 使用 p5.js 繪製開局「玩家角色設定」的圓弧方框
function drawInitialSetupBox() { // 開始定義開局設定圓弧方框繪製函式
  noStroke();
  fill(15, 23, 42, 120);
  rect(0, 0, width, height);

  const boxW = 360;
  const boxH = 385;
  const boxX = (width - boxW) / 2;
  const boxY = (height - boxH) / 2;
  const cornerRadius = 24;

  fill(0, 0, 0, 50);
  rect(boxX + 4, boxY + 8, boxW, boxH, cornerRadius);

  stroke(226, 232, 240);
  strokeWeight(2);
  fill(255, 255, 255, 248);
  rect(boxX, boxY, boxW, boxH, cornerRadius);

  noStroke();
  fill(15, 23, 42);
  textFont('Microsoft JhengHei');
  textAlign(CENTER, TOP);
  textSize(21);
  textStyle(BOLD);
  text('玩家角色設定', boxX + boxW / 2, boxY + 22);

  stroke(226, 232, 240);
  strokeWeight(1.5);
  line(boxX + 28, boxY + 56, boxX + boxW - 28, boxY + 56);

  noStroke();
  fill(51, 65, 85);
  textAlign(LEFT, CENTER);
  textSize(14);
  textStyle(BOLD);
  text('玩家暱稱：', boxX + 36, boxY + 90);
  text('上衣顏色：', boxX + 36, boxY + 140);
  text('頭髮顏色：', boxX + 195, boxY + 140);

  fill(241, 245, 249);
  rect(boxX + 26, boxY + 174, boxW - 52, 42, 12);

  fill(224, 242, 254);
  rect(boxX + 26, boxY + 230, boxW - 52, 66, 12);
  fill(3, 105, 161);
  textSize(12);
  textStyle(NORMAL);
  textAlign(LEFT, TOP);
  text('• 按下「開始玩」後即可進入場景移動玩家\n• 走進地圖上的 5 個空心橘色圓圈答題集章\n• 按住左鍵拖曳旋轉視角，滾輪縮放場景', boxX + 38, boxY + 240);
} // 結束開局設定圓弧方框繪製函式

// 使用 p5.js 在場景「右上角」繪製玩家角色設定與實際即時資訊的圓弧方框
function drawTopRightPlayerInfoBox() { // 開始定義右上角玩家資訊圓弧方框函式
  if (!playerObj || !playerObj.config) return;

  const cfg = playerObj.config;
  const hudW = 285;
  const hudH = 265;
  const hudX = width - hudW - 20;
  const hudY = 20;
  const r = 18;

  noStroke();
  fill(15, 23, 42, 45);
  rect(hudX + 3, hudY + 5, hudW, hudH, r);

  stroke(125, 211, 252, 200);
  strokeWeight(2);
  fill(255, 255, 255, 232);
  rect(hudX, hudY, hudW, hudH, r);

  noStroke();
  fill(15, 23, 42);
  textFont('Microsoft JhengHei');
  textAlign(LEFT, CENTER);
  textSize(15);
  textStyle(BOLD);
  text('玩家角色設定與即時資訊', hudX + 16, hudY + 25);

  stroke(226, 232, 240);
  strokeWeight(1.5);
  line(hudX + 14, hudY + 46, hudX + hudW - 14, hudY + 46);

  noStroke();
  textSize(13);
  textStyle(BOLD);
  fill(51, 65, 85);

  text('角色暱稱：', hudX + 16, hudY + 66);
  fill(2, 132, 199);
  text(cfg.nickname, hudX + 86, hudY + 66);

  fill(51, 65, 85);
  text('上衣顏色：', hudX + 16, hudY + 92);
  fill(cfg.shirtColor);
  stroke(148, 163, 184);
  strokeWeight(1);
  ellipse(hudX + 95, hudY + 92, 14, 14);
  noStroke();
  fill(71, 85, 105);
  textStyle(NORMAL);
  text(cfg.shirtColor.toUpperCase(), hudX + 108, hudY + 92);

  textStyle(BOLD);
  fill(51, 65, 85);
  text('頭髮顏色：', hudX + 16, hudY + 116);
  fill(cfg.hairColor);
  stroke(148, 163, 184);
  strokeWeight(1);
  ellipse(hudX + 95, hudY + 116, 14, 14);
  noStroke();
  fill(71, 85, 105);
  textStyle(NORMAL);
  text(cfg.hairColor.toUpperCase(), hudX + 108, hudY + 116);

  textStyle(BOLD);
  fill(51, 65, 85);
  text('穿戴配件：', hudX + 16, hudY + 140);
  const gearList = [];
  if (cfg.hasHat) gearList.push('遮陽帽');
  if (cfg.hasBackpack) gearList.push('小背包');
  if (cfg.hasPet) gearList.push('小寵物');
  const gearText = gearList.length > 0 ? gearList.join('、') : '無配件';
  textStyle(NORMAL);
  fill(15, 118, 110);
  text(gearText, hudX + 86, hudY + 140);

  stroke(226, 232, 240);
  strokeWeight(1.5);
  line(hudX + 14, hudY + 158, hudX + hudW - 14, hudY + 158);

  noStroke();
  textStyle(BOLD);
  fill(51, 65, 85);
  text('目前位置：', hudX + 16, hudY + 178);
  textStyle(NORMAL);
  fill(30, 41, 59);
  text(getPlayerCurrentAreaName(), hudX + 86, hudY + 178);

  textStyle(BOLD);
  fill(51, 65, 85);
  text('即時座標：', hudX + 16, hudY + 202);
  textStyle(NORMAL);
  fill(30, 41, 59);
  const coordStr = `X: ${playerObj.pos.x.toFixed(1)} , Z: ${playerObj.pos.z.toFixed(1)}`;
  text(coordStr, hudX + 86, hudY + 202);

  textStyle(BOLD);
  fill(51, 65, 85);
  text('行動狀態：', hudX + 16, hudY + 226);
  textStyle(NORMAL);
  fill(playerObj.isMoving ? color(2, 132, 199) : color(22, 163, 74));
  text(playerObj.isMoving ? '正在前往目標點...' : '站立待機中（點擊地面移動）', hudX + 86, hudY + 226);

  fill(100, 116, 139);
  textSize(11.5);
  const fovVal = threeCamera ? threeCamera.fov.toFixed(0) : 45;
  text(`攝影機視角: ${fovVal}°  ｜  縮放倍率: ${viewSize.toFixed(2)}x`, hudX + 16, hudY + 248);
} // 結束右上角玩家資訊圓弧方框函式

// p5.js 滑鼠移動事件：游標上下移動時，讓攝影機視角（FOV）由 50 度平滑變化到 20 度
function mouseMoved() { // 開始定義滑鼠移動事件函式
  if (!gameStarted || activeStamp !== null) return;
  if (threeCamera) {
    const newFov = constrain(map(mouseY, 0, windowHeight, 50, 20), 20, 50);
    threeCamera.fov = newFov;
    threeCamera.updateProjectionMatrix();
  }
} // 結束滑鼠移動事件函式

// p5.js 滑鼠按下事件：紀錄按下瞬間的滑鼠位置
function mousePressed() { // 開始定義滑鼠按下事件函式
  if (!gameStarted || activeStamp !== null) return;
  if (mouseButton === LEFT) {
    prevMouseX = mouseX;
    prevMouseY = mouseY;
    pressMouseX = mouseX;
    pressMouseY = mouseY;
    isDraggingCamera = false;
  }
} // 結束滑鼠按下事件函式

// p5.js 滑鼠拖曳事件：按住左鍵移動超過 5 像素時旋轉攝影機角度
function mouseDragged() { // 開始定義滑鼠拖曳事件函式
  if (!gameStarted || activeStamp !== null) return;
  if (mouseButton === LEFT) {
    const moveDist = dist(pressMouseX, pressMouseY, mouseX, mouseY);
    if (moveDist > 5) {
      isDraggingCamera = true;
    }

    if (isDraggingCamera) {
      const deltaX = mouseX - prevMouseX;
      const deltaY = mouseY - prevMouseY;

      cameraYaw -= deltaX * 0.008;
      cameraPitch = constrain(cameraPitch + deltaY * 0.008, 0.15, Math.PI / 2 - 0.05);

      updateCameraPosition();
    }

    prevMouseX = mouseX;
    prevMouseY = mouseY;
  }
} // 結束滑鼠拖曳事件函式

// p5.js 滑鼠放開事件：若未拖曳旋轉且未點到 UI 方框，則移動玩家至點擊位置
function mouseReleased() { // 開始定義滑鼠放開事件函式
  if (!gameStarted || activeStamp !== null) return;
  if (mouseButton === LEFT && !isDraggingCamera) {
    const isClickOnTopLeft = (mouseX >= 20 && mouseX <= 305 && mouseY >= 20 && mouseY <= 148);
    const isClickOnTopRight = (mouseX >= width - 305 && mouseX <= width - 20 && mouseY >= 20 && mouseY <= 285);
    const isClickOnBottomLeft = (mouseX >= 20 && mouseX <= 305 && mouseY >= height - 112 && mouseY <= height - 20);

    if (!isClickOnTopLeft && !isClickOnTopRight && !isClickOnBottomLeft) {
      handleSceneClick(mouseX, mouseY);
    }
  }
  isDraggingCamera = false;
} // 結束滑鼠放開事件函式

// p5.js 滑鼠滾輪事件：滾動滾輪改變 viewSize 進行場景縮放
function mouseWheel(event) { // 開始定義滑鼠滾輪事件函式
  if (!gameStarted || activeStamp !== null) return;
  viewSize = constrain(viewSize - event.delta * 0.001, 0.4, 3.0);
  updateCameraPosition();
  return false;
} // 結束滑鼠滾輪事件函式

// p5.js 視窗大小改變事件：當瀏覽器視窗縮放時同步調整 3D 畫面、2D UI 畫布與方框排版
function windowResized() { // 開始定義視窗縮放事件函式
  resizeCanvas(windowWidth, windowHeight);
  layoutAllWidgets();

  if (threeCamera && renderer) {
    threeCamera.aspect = window.innerWidth / window.innerHeight;
    threeCamera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
} // 結束視窗縮放事件函式