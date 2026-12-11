// ========================================
// FourWays ONLINE SYSTEM
// Supabase接続・ルーム作成・参加・待機
// ========================================

const SUPABASE_URL = "https://mdelzfwcuszpfovhdxsj.supabase.co";
const SUPABASE_KEY = "sb_publishable_th3ofJ3Gpby51m7NMFQy3w_dccgZjiy";

let supabaseClient = null;
let onlineUser = null;
let currentRoom = null;
let roomChannel = null;
let gameStateChannel = null;
let currentSeat = null;
let isOnlineReady = false;
// ========================================
// オンラインゲーム状態 保存・読み込み
// ========================================

async function saveOnlineGameState(gameState) {
  if (!supabaseClient || !currentRoom) return false;

  try {
    const { error } = await supabaseClient
      .from("fourways_game_states")
      .upsert({
        room_id: currentRoom.id,
        game_state: gameState,
        updated_at: new Date().toISOString()
      }, {
        onConflict: "room_id"
      });

    if (error) throw error;

    console.log("ゲーム状態保存成功");
    return true;

  } catch (error) {
    console.error("ゲーム状態保存エラー:", error);
    return false;
  }
}

// ゲーム状態を読み込む
async function loadOnlineGameState() {
  if (!supabaseClient || !currentRoom) return null;

  try {
    const { data, error } = await supabaseClient
      .from("fourways_game_states")
      .select("game_state")
      .eq("room_id", currentRoom.id)
      .maybeSingle();

    if (error) throw error;

    return data ? data.game_state : null;

  } catch (error) {
    console.error("ゲーム状態読み込みエラー:", error);
    return null;
  }
}

// 座席
const SEAT_NAMES = {
  1: "RED",
  2: "BLUE",
  3: "GREEN",
  4: "PURPLE"
};

const SEAT_COLORS = {
  1: "#ed4b50",
  2: "#398bea",
  3: "#31c58a",
  4: "#a66be8"
};

// ========================================
// Supabase初期化
// ========================================

async function initializeOnline() {
  const status = document.getElementById("onlineStatus");

  try {
    if (!window.supabase) {
      throw new Error("Supabaseライブラリが読み込まれていません");
    }

    if (status) status.textContent = "接続しています...";

    supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY
    );

    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    if (data.session) {
      onlineUser = data.session.user;
    } else {
      const result = await supabaseClient.auth.signInAnonymously();

      if (result.error) throw result.error;

      onlineUser = result.data.user;
    }

    if (!onlineUser) {
      throw new Error("ユーザー情報を取得できませんでした");
    }

    isOnlineReady = true;

    if (status) {
      status.textContent = "🟢 オンライン接続成功！";
      status.className = "online-status success";
    }

    setupOnlineUI();

    console.log("FourWaysオンライン接続成功", onlineUser.id);

    return true;

  } catch (error) {
    console.error("オンライン接続エラー:", error);

    if (status) {
      status.textContent = "🔴 " + error.message;
      status.className = "online-status error";
    }

    isOnlineReady = false;
    return false;
  }
}

// ========================================
// オンラインUIを追加
// ========================================

function setupOnlineUI() {
  const modeSelect = document.getElementById("gameMode");
  const setupPanel = document.getElementById("setupPanel");
  const startButton = document.getElementById("startGame");

  if (!modeSelect || !setupPanel) {
    console.error("ゲーム設定画面が見つかりません");
    return;
  }

  // オンラインモードを選択肢に追加
  if (!modeSelect.querySelector('option[value="online"]')) {
    const option = document.createElement("option");
    option.value = "online";
    option.textContent = "オンライン対戦";
    modeSelect.appendChild(option);
  }

  // 二重作成防止
  if (document.getElementById("onlinePanel")) {
    updateOnlineMode();
    return;
  }

  // ========================================
  // CSS
  // ========================================

  const style = document.createElement("style");

  style.textContent = `
    /* オンラインパネル全体 */
    .online-panel {
      display: none;
      width: 100%;
      box-sizing: border-box;
      background: #202d42;
      border: 1px solid #52637d;
      border-radius: 12px;
      padding: 18px;
      gap: 12px;
      flex-direction: column;
      align-items: center;
      margin-top: 12px;
    }

    .online-panel.visible {
      display: flex;
    }

    /* 見出し */
    .online-panel h3 {
      margin: 0;
      width: 100%;
      text-align: center;
      color: #f4cd54;
    }

    /* 説明 */
    .online-panel p {
      width: 100%;
      text-align: center;
      color: #aab8cd;
      font-size: 12px;
      margin: 0;
    }

    /* ボタン共通 */
    .online-panel button {
      box-sizing: border-box;
      cursor: pointer;
    }

    /* 部屋を作るボタン */
    #createRoomButton {
      width: 100%;
      max-width: 320px;
      margin: 0 auto;
      background: #d9ad38;
      color: #171717;
      border-color: #d9ad38;
    }

    /* または */
    .online-divider {
      width: 100%;
      text-align: center;
      color: #8190a8;
      padding: 2px 0;
    }

    /* ルーム参加エリア */
    .room-join-row {
      display: flex;
      align-items: stretch;
      justify-content: center;
      gap: 16px;
      width: 100%;
      box-sizing: border-box;
    }

    /* ルームコード入力 */
    .room-join-row input {
      flex: 1;
      width: 0;
      min-width: 0;
      box-sizing: border-box;
      padding: 13px 10px;
      border-radius: 8px;
      border: 1px solid #52637d;
      background: #101522;
      color: white;
      font-size: 16px;
      text-align: center;
      letter-spacing: 3px;
    }

    /* 参加ボタン */
    .room-join-row button {
      flex: 1;
      width: 0;
      min-width: 0;
      padding: 13px 10px;
    }

    /* ルーム表示 */
    .online-room {
      display: none;
      width: 100%;
      box-sizing: border-box;
      background: #101522;
      padding: 15px;
      border-radius: 10px;
      margin-top: 8px;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }

    .online-room.visible {
      display: flex;
    }

    /* ルームコード */
    .room-code {
      width: 100%;
      font-size: 30px;
      font-weight: bold;
      color: #f4cd54;
      text-align: center;
      letter-spacing: 6px;
      margin: 12px 0;
    }

    /* プレイヤー一覧 */
    #onlinePlayerList {
      display: flex;
      flex-direction: column;
      width: 100%;
      gap: 7px;
    }

    .online-player {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      box-sizing: border-box;
      padding: 11px;
      border-radius: 7px;
      background: #29364a;
      font-size: 13px;
    }

    .online-player.waiting {
      color: #8190a8;
    }

    .online-player.joined {
      border-left: 4px solid #31c58a;
      color: white;
    }

    .online-player-name {
      font-weight: bold;
    }

    /* メッセージ */
    .online-message {
      width: 100%;
      text-align: center;
      font-size: 12px;
      color: #aab8cd;
      min-height: 18px;
      margin-top: 10px;
    }

    /* 接続ステータス */
    .online-status {
      text-align: center;
      margin: 12px auto;
      font-size: 12px;
      color: #aab8cd;
    }

    .online-status.success {
      color: #31c58a;
    }

    .online-status.error {
      color: #ed4b50;
    }

    /* ルーム内ボタン */
    .room-buttons {
      display: flex;
      justify-content: center;
      gap: 8px;
      margin-top: 12px;
      width: 100%;
    }

    .room-buttons button {
      flex: 1;
    }

    /* スマホ */
    @media (max-width: 550px) {
      .online-panel {
        padding: 12px;
      }

      .room-join-row {
        gap: 8px;
      }

      .room-join-row input,
      .room-join-row button {
        font-size: 13px;
        padding: 12px 6px;
      }

      .room-code {
        font-size: 25px;
      }
    }
  `;

  document.head.appendChild(style);

  // ========================================
  // HTML
  // ========================================

  const panel = document.createElement("div");

  panel.id = "onlinePanel";
  panel.className = "online-panel";

  panel.innerHTML = `
    <h3>🌐 ONLINE MATCH</h3>

    <p>友達と4人でFourWaysをプレイしよう！</p>

    <button id="createRoomButton">
      ＋ 部屋を作る
    </button>

    <div class="online-divider">
      ― または ―
    </div>

    <div class="room-join-row">
      <input
        id="roomCodeInput"
        type="text"
        maxlength="6"
        inputmode="numeric"
        placeholder="6桁のルームコード"
      >

      <button id="joinRoomButton">
        部屋に参加する
      </button>
    </div>

    <div id="onlineRoom" class="online-room">

      <div style="text-align:center;color:#aab8cd;width:100%;">
        ROOM CODE
      </div>

      <div id="roomCodeDisplay" class="room-code"></div>

      <button id="copyRoomCodeButton">
        📋 コードをコピー
      </button>

      <h3 style="margin-top:20px;">PLAYERS</h3>

      <div id="onlinePlayerList"></div>

      <div id="roomMessage" class="online-message">
        参加者を待っています...
      </div>

      <button id="leaveRoomButton" style="margin-top:12px;">
        ルームから退出
      </button>

      <button id="startOnlineGameButton" style="display:none;">
  4人で対戦開始
</button>

    </div>
  `;

  // スタートボタンの前にオンラインパネルを挿入
  if (startButton) {
    setupPanel.insertBefore(panel, startButton);
  } else {
    setupPanel.appendChild(panel);
  }

  // ========================================
  // イベント登録
  // ========================================

  modeSelect.addEventListener("change", updateOnlineMode);

  document.getElementById("createRoomButton")
    .addEventListener("click", createRoom);

  document.getElementById("joinRoomButton")
    .addEventListener("click", joinRoom);

  document.getElementById("copyRoomCodeButton")
    .addEventListener("click", copyRoomCode);

  document.getElementById("leaveRoomButton")
    .addEventListener("click", () => leaveRoom());

  // 数字だけ入力
  document.getElementById("roomCodeInput")
    .addEventListener("input", event => {
      event.target.value = event.target.value
        .replace(/\D/g, "")
        .slice(0, 6);
    });

  updateOnlineMode();
}

// ========================================
// オンラインモード切り替え
// ========================================

function updateOnlineMode() {
  const modeSelect = document.getElementById("gameMode");
  const panel = document.getElementById("onlinePanel");
  const startButton = document.getElementById("startGame");

  if (!modeSelect || !panel) return;

  const onlineMode = modeSelect.value === "online";

  panel.classList.toggle("visible", onlineMode);
}

// ========================================
// 6桁ルームコード生成
// ========================================

function generateRoomCode() {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);

  return String(array[0] % 1000000).padStart(6, "0");
}

// ========================================
// 部屋作成
// ========================================

async function createRoom() {
  if (!isOnlineReady || !onlineUser) {
    alert("オンライン接続が完了していません");
    return;
  }

  if (currentRoom) {
    alert("すでにルームに参加しています。先に退出してください。");
    return;
  }

  const button = document.getElementById("createRoomButton");

  button.disabled = true;
  button.textContent = "作成中...";

  try {
    let room = null;

    // コード重複時は最大10回再試行
    for (let i = 0; i < 10; i++) {
      const code = generateRoomCode();

      const result = await supabaseClient
        .from("fourways_rooms")
        .insert({
          room_code: code,
          host_id: onlineUser.id,
          status: "waiting"
        })
        .select()
        .single();

      if (!result.error) {
        room = result.data;
        break;
      }

      // 重複コード以外のエラーは中断
      if (result.error.code !== "23505") {
        throw result.error;
      }
    }

    if (!room) {
      throw new Error("ルームコードを発行できませんでした");
    }

    // ホストをRED席に登録
    const { error: playerError } = await supabaseClient
      .from("fourways_players")
      .insert({
        room_id: room.id,
        user_id: onlineUser.id,
        player_name: "RED",
        seat: 1
      });

    if (playerError) {
      // プレイヤー登録に失敗したら部屋も削除
      await supabaseClient
        .from("fourways_rooms")
        .delete()
        .eq("id", room.id);

      throw playerError;
    }

    await enterRoom(room, 1);

  } catch (error) {
    console.error("部屋作成エラー:", error);
    alert("ルーム作成エラー: " + error.message);

  } finally {
    button.disabled = false;
    button.textContent = "＋ 部屋を作る";
  }
}

// ========================================
// 部屋参加
// ========================================

async function joinRoom() {
  if (!isOnlineReady || !onlineUser) {
    alert("オンライン接続が完了していません");
    return;
  }

  if (currentRoom) {
    alert("すでにルームに参加しています。先に退出してください。");
    return;
  }

  const input = document.getElementById("roomCodeInput");
  const code = input.value.trim();

  if (!/^\d{6}$/.test(code)) {
    alert("6桁のルームコードを入力してください");
    return;
  }

  const button = document.getElementById("joinRoomButton");

  button.disabled = true;
  button.textContent = "参加中...";

  try {
    // ルーム検索
    const { data: room, error } = await supabaseClient
      .from("fourways_rooms")
      .select("*")
      .eq("room_code", code)
      .eq("status", "waiting")
      .maybeSingle();

    if (error) throw error;

    if (!room) {
      throw new Error("ルームが見つからないか、対戦中です");
    }

    // すでに参加済みか確認
    const { data: existing, error: existingError } =
      await supabaseClient
        .from("fourways_players")
        .select("*")
        .eq("room_id", room.id)
        .eq("user_id", onlineUser.id)
        .maybeSingle();

    if (existingError) throw existingError;

    if (existing) {
      await enterRoom(room, existing.seat);
      return;
    }

    // 現在の参加者を取得
    const { data: players, error: playersError } =
      await supabaseClient
        .from("fourways_players")
        .select("seat")
        .eq("room_id", room.id);

    if (playersError) throw playersError;

    if (players.length >= 4) {
      throw new Error("このルームは満員です");
    }

    // 空席を探す
    const usedSeats = players.map(p => p.seat);

    const seat = [1, 2, 3, 4].find(
      number => !usedSeats.includes(number)
    );

    if (!seat) {
      throw new Error("空き席がありません");
    }

    // プレイヤー登録
    const { error: joinError } = await supabaseClient
      .from("fourways_players")
      .insert({
        room_id: room.id,
        user_id: onlineUser.id,
        player_name: SEAT_NAMES[seat],
        seat: seat
      });

    if (joinError) {
      if (joinError.code === "23505") {
        throw new Error("席が埋まりました。もう一度参加してください。");
      }

      throw joinError;
    }

    await enterRoom(room, seat);

  } catch (error) {
    console.error("参加エラー:", error);
    alert("参加エラー: " + error.message);

  } finally {
    button.disabled = false;
    button.textContent = "部屋に参加する";
  }
}

// ========================================
// ルーム入室
// ========================================

async function enterRoom(room, seat) {
  currentRoom = room;
  currentSeat = seat;

  const roomElement = document.getElementById("onlineRoom");
  const codeElement = document.getElementById("roomCodeDisplay");
  const messageElement = document.getElementById("roomMessage");

 

  // リアルタイム購読
  roomChannel = supabaseClient
    .channel("fourways-room-" + room.id)

    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "fourways_players",
        filter: "room_id=eq." + room.id
      },
      () => {
        refreshRoom();
      }
    )

    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "fourways_rooms",
        filter: "id=eq." + room.id
      },
      () => {
        refreshRoom();
      }
    )

    .subscribe(status => {
      if (status === "SUBSCRIBED") {
        console.log("ルーム同期開始");
      }

      if (status === "CHANNEL_ERROR") {
        console.warn("ルーム同期エラー");
      }
    });
  // ========================================
  // ゲーム状態のリアルタイム受信
  // ========================================

  // 古いゲーム状態チャンネルを解除
  if (gameStateChannel) {
    await supabaseClient.removeChannel(gameStateChannel);
    gameStateChannel = null;
  }

  // ゲーム状態テーブルを監視
  gameStateChannel = supabaseClient
    .channel("fourways-game-state-" + room.id)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "fourways_game_states",
        filter: "room_id=eq." + room.id
      },
      
payload => {
  if (payload.new && payload.new.game_state) {
    const state = payload.new.game_state;

    window.latestOnlineGameState = state;

    console.log("オンラインゲーム状態を受信しました", state);

    // ゲーム画面が表示済みなら盤面に反映
    const gameArea = document.getElementById("gameArea");

    if (
      gameArea &&
      !gameArea.classList.contains("hidden") &&
      typeof window.applyOnlineGameState === "function"
    ) {
      window.applyOnlineGameState(state);
    }
  }
})

    .subscribe(status => {
      if (status === "SUBSCRIBED") {
        console.log("ゲーム状態のリアルタイム受信開始");
      }

      if (status === "CHANNEL_ERROR") {
        console.warn("ゲーム状態の受信エラー");
      }
    });

 // 入室時にすでに保存されている状態も読み込む
const savedState = await loadOnlineGameState();

if (savedState) {
  window.latestOnlineGameState = savedState;
  console.log("保存済みゲーム状態を読み込みました", savedState);
}

// ルーム画面を表示
if (roomElement) {
  roomElement.classList.add("visible");
}

// ルームコードを表示
if (codeElement) {
  codeElement.textContent = room.room_code;
}

// メッセージを表示
if (messageElement) {
  messageElement.textContent = "参加者を待っています...";
}

// 参加者一覧を更新
await refreshRoom();

console.log("ルーム入室完了:", room.room_code, "席:", seat);
}

// ========================================
// 参加者一覧更新
// ========================================


async function refreshRoom() {
  if (!currentRoom || !supabaseClient) return;

  try {
    // ルーム情報を取得
    const { data: room, error: roomError } =
      await supabaseClient
        .from("fourways_rooms")
        .select("*")
        .eq("id", currentRoom.id)
        .maybeSingle();

    if (roomError) throw roomError;

    if (!room) {
      alert("ルームが終了しました");
      await leaveRoom(false);
      return;
    }

    currentRoom = room;
    // 対戦開始状態を確認

// 対戦開始状態を確認
if (room.status === "playing") {

  // オンライン開始ボタンを隠す
  const startButton =
    document.getElementById("startOnlineGameButton");

  if (startButton) {
    startButton.style.display = "none";
  }

  // ゲームをまだ開始していない場合  
if (typeof startGame === "function" && !gameStarted) {
  startGame();
}

// 保存済み状態があれば反映
if (
  window.latestOnlineGameState &&
  typeof window.applyOnlineGameState === "function"
) {
  window.applyOnlineGameState(window.latestOnlineGameState);
}


  return;
}


    // 参加者一覧を取得
    const { data: players, error } =
      await supabaseClient
        .from("fourways_players")
        .select("*")
        .eq("room_id", room.id)
        .order("seat");

    if (error) throw error;

    const list = document.getElementById("onlinePlayerList");
    const message = document.getElementById("roomMessage");

    if (!list || !message) return;

    list.innerHTML = "";

    // 4人分の座席を表示
    for (let seat = 1; seat <= 4; seat++) {
      const player = players.find(p => p.seat === seat);

      const item = document.createElement("div");
      item.className = "online-player " +
        (player ? "joined" : "waiting");

      const name = document.createElement("span");
      name.className = "online-player-name";
      name.textContent = "● " + SEAT_NAMES[seat];
      name.style.color = SEAT_COLORS[seat];

      const state = document.createElement("span");

      if (player) {
        state.textContent =
          player.user_id === onlineUser.id
            ? "あなた"
            : "参加済み";
      } else {
        state.textContent = "参加待ち";
      }

      item.appendChild(name);
      item.appendChild(state);
      list.appendChild(item);
    }

    // 参加人数メッセージ
    if (players.length === 4) {
      message.textContent =
        "🎉 4人そろいました！対戦開始の準備ができました！";
    } else {
      message.textContent =
        players.length + "/4 人参加中。残り" +
        (4 - players.length) + "人を待っています...";
    }

    // 対戦開始ボタンの表示
    const startButton =
      document.getElementById("startOnlineGameButton");

    if (startButton) {
      const isHost =
        currentRoom.host_id === onlineUser.id;

      const canStart =
        players.length === 4 && isHost;

      startButton.style.display =
        canStart ? "block" : "none";

      startButton.disabled = !canStart;
    }

  } catch (error) {
    console.error("ルーム更新エラー:", error);
  }
}

// ========================================
// ルームコードコピー
// ========================================

async function copyRoomCode() {
  if (!currentRoom) return;

  const button = document.getElementById("copyRoomCodeButton");

  try {
    await navigator.clipboard.writeText(currentRoom.room_code);

    if (button) {
      button.textContent = "コピーしました！";

      setTimeout(() => {
        if (button) button.textContent = "📋 コードをコピー";
      }, 2000);
    }

  } catch (error) {
    alert("ルームコード: " + currentRoom.room_code);
  }
}

// ========================================
// ルーム退出
// ========================================

async function leaveRoom(showMessage = true) {
  if (!currentRoom || !onlineUser) return;

  const roomId = currentRoom.id;
  const isHost = currentRoom.host_id === onlineUser.id;

  try {
    // リアルタイム購読を解除
    if (roomChannel) {
      await supabaseClient.removeChannel(roomChannel);
      roomChannel = null;
    }
    
    // ゲーム状態チャンネルも解除
if (gameStateChannel) {
  await supabaseClient.removeChannel(gameStateChannel);
  gameStateChannel = null;
}

    if (isHost) {
      // ホスト退出時はルームを削除
      const { error } = await supabaseClient
        .from("fourways_rooms")
        .delete()
        .eq("id", roomId);

      if (error) throw error;

    } else {
      // 通常参加者は自分だけ削除
      const { error } = await supabaseClient
        .from("fourways_players")
        .delete()
        .eq("room_id", roomId)
        .eq("user_id", onlineUser.id);

      if (error) throw error;
    }

    currentRoom = null;
    currentSeat = null;

    const roomElement = document.getElementById("onlineRoom");
    const messageElement = document.getElementById("roomMessage");

    if (roomElement) {
      roomElement.classList.remove("visible");
    }

    if (showMessage && messageElement) {
      messageElement.textContent = "ルームから退出しました";
    }

    console.log("ルーム退出成功");

  } catch (error) {
    console.error("退出エラー:", error);
    alert("退出エラー: " + error.message);
  }
}

// ========================================
// 外部から使う関数
// ========================================

window.initializeOnline = initializeOnline;
window.getOnlineClient = () => supabaseClient;
window.getOnlineUser = () => onlineUser;
window.getCurrentOnlineRoom = () => currentRoom;
window.getCurrentOnlineSeat = () => currentSeat;
window.leaveOnlineRoom = leaveRoom;

window.saveOnlineGameState = saveOnlineGameState;
window.loadOnlineGameState = loadOnlineGameState;

// ==============================
// オンライン対戦開始
// ==============================

async function startOnlineGame() {
  if (!currentRoom) return;

 const { data: authData } = await supabaseClient.auth.getUser();
  const user = authData?.user;

  if (!user) {
    alert("ログイン情報が確認できません");
    return;
  }

  // ホストのみ開始できる
  if (currentRoom.host_id !== user.id) {
    alert("ホストのみ対戦を開始できます");
    return;
  }

  // 参加人数を確認
  const { data: players, error: playerError } =
  await supabaseClient
    .from("fourways_players")
    .select("id")
    .eq("room_id", currentRoom.id);

  if (playerError) {
    alert("プレイヤー確認に失敗しました");
    console.error(playerError);
    return;
  }

  if (!players || players.length !== 4) {
    alert("4人全員が参加してから開始してください");
    return;
  }

  // ルームを対戦中に変更
  const { data: updatedRoom, error } =
  await supabaseClient
    .from("fourways_rooms")
    .update({ status: "playing" })
    .eq("id", currentRoom.id)
    .eq("status", "waiting")
    .select()
    .maybeSingle();

if (error || !updatedRoom) {
  alert("対戦開始に失敗しました。");
  console.error(error || "ルームが更新されていません");
  return;
}

  // ゲームを初期化
  if (typeof startGame === "function") {
    startGame();
  } else {
    console.error("startGame関数が見つかりません");
    return;
  }

  // 初期ゲーム状態をSupabaseに保存
  const initialState = getGameState();
  await saveOnlineGameState(initialState);

  console.log("オンライン対戦の初期状態を保存しました");


  const message = document.getElementById("roomMessage");

  if (message) {
    message.textContent = "対戦開始！ゲーム準備中です。";
  }

  const button = document.getElementById("startOnlineGameButton");

  if (button) {
    button.style.display = "none";
  }
}

document.addEventListener("click", function (event) {
  const button = event.target.closest("#startOnlineGameButton");

  if (button) {
    startOnlineGame();
  }
});
// ========================================
// オンライン接続の自動開始
// ========================================

window.addEventListener("load", async () => {
  const status = document.getElementById("onlineStatus");

  if (status) {
    status.textContent = "オンライン接続を開始しています...";
  }

  try {
    const success = await initializeOnline();

    if (!success && status) {
      status.textContent = "接続失敗。ページを再読み込みしてください。";
    }
  } catch (error) {
    console.error("オンライン自動起動エラー:", error);

    if (status) {
      status.textContent = "接続エラー: " + error.message;
    }
  }
});