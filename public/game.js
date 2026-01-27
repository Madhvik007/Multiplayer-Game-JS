const socket = io({
    transports: ['websocket', 'polling'], // Try websocket first
    reconnection: true,
    reconnectionAttempts: 5
});

const config = {
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    parent: 'game-container',
    backgroundColor: '#333',
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
    },
    scene: {
        preload: preload,
        create: create,
        update: update
    }
};

const game = new Phaser.Game(config);

let players = {};
let currentLevel = null;
let cursors;
let myId = null;
let isGameActive = false;
let isCustomRoom = false;
let currentRoomCode = null;

// UI Elements
const loginScreen = document.getElementById('login-screen');
const lobbyScreen = document.getElementById('lobby-screen');
const customRoomScreen = document.getElementById('custom-room-screen');
const gameContainer = document.getElementById('game-container');
const playerList = document.getElementById('player-list');
const customPlayerList = document.getElementById('custom-player-list');
const readyBtn = document.getElementById('ready-btn');
const customReadyBtn = document.getElementById('custom-ready-btn');
const joinBtn = document.getElementById('join-btn');
const usernameInput = document.getElementById('username');
const timerDiv = document.getElementById('timer');
const levelNameDiv = document.getElementById('level-name');
const restartBtn = document.getElementById('restart-btn');
const joinCustomBtn = document.getElementById('join-custom-btn');
const roomCodeInput = document.getElementById('room-code-input');
const joinRoomBtn = document.getElementById('join-room-btn');
const customJoinArea = document.getElementById('custom-join-area');
const leaveCustomBtn = document.getElementById('leave-custom-btn');
const leaveLobbyBtn = document.getElementById('leave-lobby-btn');
const roomCodeText = document.getElementById('room-code-text');
const customLevelName = document.getElementById('custom-level-name');

// Chat Elements
const chatContainer = document.getElementById('chat-container');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatSendBtn = document.getElementById('chat-send-btn');

// Mobile Controls
const btnLeft = document.getElementById('btn-left');
const btnRight = document.getElementById('btn-right');
const btnJump = document.getElementById('btn-jump');

let mobileInputs = {
    left: false,
    right: false,
    jump: false
};

const addTouchEvents = (btn, key) => {
    const start = (e) => { e.preventDefault(); mobileInputs[key] = true; };
    const end = (e) => { e.preventDefault(); mobileInputs[key] = false; };
    btn.addEventListener('mousedown', start);
    btn.addEventListener('touchstart', start, { passive: false });
    btn.addEventListener('mouseup', end);
    btn.addEventListener('touchend', end);
    btn.addEventListener('mouseleave', end);
};

if (btnLeft && btnRight && btnJump) {
    addTouchEvents(btnLeft, 'left');
    addTouchEvents(btnRight, 'right');
    addTouchEvents(btnJump, 'jump');
}

// ========== Login & Lobby Logic ==========

joinBtn.addEventListener('click', () => {
    const name = usernameInput.value.trim();
    if (name) {
        socket.emit('join', name);
        loginScreen.style.display = 'none';
        lobbyScreen.style.display = 'block';
        chatContainer.style.display = 'flex';
    }
});

usernameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') joinBtn.click();
});

joinCustomBtn.addEventListener('click', () => {
    customJoinArea.classList.toggle('visible');
});

joinRoomBtn.addEventListener('click', () => {
    const code = roomCodeInput.value.trim().toUpperCase();
    const name = usernameInput.value.trim() || 'Player';
    if (code.length === 4) {
        socket.emit('join', name);
        socket.emit('joinCustomRoom', code);
    }
});

roomCodeInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') joinRoomBtn.click();
});

readyBtn.addEventListener('click', () => {
    socket.emit('ready');
});

customReadyBtn.addEventListener('click', () => {
    socket.emit('ready');
});

restartBtn.addEventListener('click', () => {
    socket.emit('restart');
});

leaveCustomBtn.addEventListener('click', () => {
    socket.emit('leaveCustomRoom');
});

if (leaveLobbyBtn) {
    leaveLobbyBtn.addEventListener('click', () => {
        socket.emit('leaveCustomRoom');
    });
}

// ========== Socket Setup ==========

socket.on('connect', () => {
    myId = socket.id;
    console.log('Socket connected:', socket.id);
});

socket.on('init', (data) => {
    console.log('Init event received:', data);
    players = data.players;
    updateLobbyUI();

    // Check if we should test a level from editor
    checkTestLevel();
});

socket.on('playerUpdate', (updatedPlayers) => {
    players = updatedPlayers;
    if (isCustomRoom) {
        updateCustomRoomUI();
    } else {
        updateLobbyUI();
    }
});

socket.on('gameStart', (data) => {
    hideAllScreens();
    gameContainer.style.display = 'block';
    timerDiv.style.display = 'block';
    levelNameDiv.style.display = 'block';
    restartBtn.style.display = 'block';

    currentLevel = data.currentLevel;
    isGameActive = true;
});

socket.on('levelChange', (level) => {
    currentLevel = level;
});

socket.on('lobbyReset', (updatedPlayers) => {
    players = updatedPlayers;
    isGameActive = false;
    hideAllScreens();

    if (isCustomRoom) {
        customRoomScreen.style.display = 'block';
        chatContainer.style.display = 'flex';
        updateCustomRoomUI();
    } else {
        lobbyScreen.style.display = 'block';
        chatContainer.style.display = 'flex';
        updateLobbyUI();
    }

    timerDiv.style.display = 'none';
    levelNameDiv.style.display = 'none';
    restartBtn.style.display = 'none';
});

socket.on('state', (gameState) => {
    if (!isGameActive) return;
    players = gameState.players;
    currentLevel = gameState.currentLevel;

    if (gameState.levelTimer > 0) {
        timerDiv.innerText = Math.ceil(gameState.levelTimer);
    } else {
        timerDiv.innerText = "";
    }

    if (currentLevel) {
        levelNameDiv.innerText = currentLevel.name;
    }
});

socket.on('gameComplete', () => {
    levelNameDiv.innerText = "🎉 GAME COMPLETE! 🎉";
    timerDiv.innerText = "";
});

socket.on('playerJump', (data) => {
    const scene = game.scene.scenes[0];
    if (scene) {
        scene.sound.play('jump');
    }
});

// ========== Custom Room Events ==========

socket.on('customRoomCreated', (data) => {
    console.log('Received customRoomCreated:', data);
    isCustomRoom = true;
    currentRoomCode = data.roomCode;
    players = data.players;

    hideAllScreens();
    customRoomScreen.style.display = 'block';
    chatContainer.style.display = 'flex';

    console.log('Setting room code text to:', data.roomCode);
    console.log('roomCodeText element:', roomCodeText);

    if (roomCodeText) {
        roomCodeText.textContent = data.roomCode;
    } else {
        console.error('roomCodeText element not found!');
    }

    customLevelName.textContent = data.levelData.name || 'Custom Level';
    updateCustomRoomUI();
});

socket.on('customRoomJoined', (data) => {
    isCustomRoom = true;
    currentRoomCode = data.roomCode;
    players = data.players;

    hideAllScreens();
    customRoomScreen.style.display = 'block';
    chatContainer.style.display = 'flex';
    roomCodeText.textContent = data.roomCode;
    customLevelName.textContent = data.levelData.name || 'Custom Level';
    updateCustomRoomUI();
});

socket.on('customRoomError', (data) => {
    alert('Error: ' + data.message);
});

socket.on('returnedToMain', (data) => {
    isCustomRoom = false;
    currentRoomCode = null;
    players = data.players;

    hideAllScreens();
    lobbyScreen.style.display = 'block';
    chatContainer.style.display = 'flex';
    updateLobbyUI();
});

socket.on('customLevelComplete', () => {
    levelNameDiv.innerText = "✨ Level Complete! ✨";
    timerDiv.innerText = "";
});

socket.on('hostChanged', (data) => {
    // Host changed notification
    console.log('New host:', data.hostId);
});

// ========== Chat Logic ==========

function addChatMessage(sender, text, isSystem = false) {
    const msgDiv = document.createElement('div');
    msgDiv.className = 'chat-message' + (isSystem ? ' system' : '');

    if (isSystem) {
        msgDiv.innerText = text;
    } else {
        msgDiv.innerHTML = `<span class="sender">${sender}:</span>${text.replace(/</g, "&lt;").replace(/>/g, "&gt;")}`;
    }

    chatMessages.appendChild(msgDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

chatSendBtn.addEventListener('click', () => {
    const text = chatInput.value.trim();
    if (text) {
        socket.emit('chatMessage', text);
        chatInput.value = '';
    }
});

chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') chatSendBtn.click();
});

// Prevent game inputs when typing in chat
chatInput.addEventListener('focus', () => {
    // Disable game input processing if needed, or just rely on focus
    // For Phaser, we might need to disable keyboard capture
    game.input.keyboard.enabled = false;
});

chatInput.addEventListener('blur', () => {
    game.input.keyboard.enabled = true;
});

socket.on('chatMessage', (data) => {
    addChatMessage(data.senderName, data.text);

    // In-game chat bubble
    if (isGameActive && players[data.senderId]) {
        const player = players[data.senderId];
        // We need to access the Phaser scene to add text
        // Dispatch a custom event or use a global reference if needed
        // Since 'game' is global, we can try to access the active scene
        const scene = game.scene.scenes[0];
        if (scene && scene.showChatBubble) {
            scene.showChatBubble(data.senderId, data.text);
        }
    }
});

// Mobile Chat Toggle
const mobileChatToggle = document.getElementById('mobile-chat-toggle');
if (mobileChatToggle) {
    mobileChatToggle.addEventListener('click', () => {
        if (chatContainer.style.display === 'none' || chatContainer.style.display === '') {
            chatContainer.style.display = 'flex';
        } else {
            chatContainer.style.display = 'none';
        }
    });
}

// Toggle chat with Enter key during game
document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && isGameActive) {
        if (document.activeElement === chatInput) {
            // If already focused, send message (handled by other listener) or blur
            // Let the other listener handle send. If empty, maybe blur?
            if (chatInput.value === '') {
                chatInput.blur();
                chatContainer.style.display = 'none'; // Hide on close if desired, or keep open
            }
        } else {
            // Open chat
            chatContainer.style.display = 'flex';
            chatInput.focus();
            e.preventDefault(); // Prevent other actions
        }
    }
});

// ========== Phaser Setup ==========

function preload() {
    this.load.audio('jump', 'audio/cartoon-jump-6462.mp3');
}

function create() {
    const self = this;
    this.graphics = this.add.graphics();
    this.textObjects = {};

    cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.W,
        left: Phaser.Input.Keyboard.KeyCodes.A,
        down: Phaser.Input.Keyboard.KeyCodes.S,
        right: Phaser.Input.Keyboard.KeyCodes.D
    });

    this.chatBubbles = {};
}

Phaser.Scene.prototype.showChatBubble = function (playerId, text) {
    if (this.chatBubbles[playerId]) {
        this.chatBubbles[playerId].destroy();
    }

    const bubble = this.add.container(0, 0);
    const bg = this.add.graphics();
    const msg = this.add.text(0, 0, text, {
        fontSize: '12px',
        fill: '#000',
        backgroundColor: '#fff',
        padding: { x: 5, y: 3 },
        wordWrap: { width: 150 }
    });
    msg.setOrigin(0.5, 1);

    bg.fillStyle(0xffffff, 1);
    bg.fillRoundedRect(-msg.width / 2 - 2, -msg.height - 2, msg.width + 4, msg.height + 4, 4);

    bubble.add([bg, msg]);
    this.chatBubbles[playerId] = bubble;

    // Auto destroy
    this.time.delayedCall(4000, () => {
        if (this.chatBubbles[playerId] === bubble) {
            bubble.destroy();
            delete this.chatBubbles[playerId];
        }
    });
};

function hideAllScreens() {
    loginScreen.style.display = 'none';
    lobbyScreen.style.display = 'none';
    customRoomScreen.style.display = 'none';
    gameContainer.style.display = 'none';
    chatContainer.style.display = 'none';
}

function updateLobbyUI() {
    playerList.innerHTML = '';
    for (const id in players) {
        const p = players[id];
        const li = document.createElement('li');
        li.innerHTML = `<span style="display:inline-block;width:12px;height:12px;background:${p.color};border-radius:50%;margin-right:8px;"></span>${p.name} ${p.isReady ? '<span class="ready-status">(READY)</span>' : ''}`;
        playerList.appendChild(li);

        if (id === myId) {
            readyBtn.innerText = p.isReady ? "Unready" : "Ready Up";
            readyBtn.className = p.isReady ? "not-ready" : "ready";
        }
    }
}

function updateCustomRoomUI() {
    customPlayerList.innerHTML = '';
    for (const id in players) {
        const p = players[id];
        const li = document.createElement('li');
        li.innerHTML = `<span style="display:inline-block;width:12px;height:12px;background:${p.color};border-radius:50%;margin-right:8px;"></span>${p.name} ${p.isReady ? '<span class="ready-status">(READY)</span>' : ''}`;
        customPlayerList.appendChild(li);

        if (id === myId) {
            customReadyBtn.innerText = p.isReady ? "Unready" : "Ready Up";
            customReadyBtn.className = p.isReady ? "not-ready" : "ready";
        }
    }
}

// ========== Test Level from Editor ==========

function checkTestLevel() {
    const urlParams = new URLSearchParams(window.location.search);
    const isTest = urlParams.get('testLevel') === 'true';
    const isHost = urlParams.get('hostLevel') === 'true';

    console.log('checkTestLevel called - isTest:', isTest, 'isHost:', isHost);

    if (isTest || isHost) {
        const levelJson = localStorage.getItem('customLevel');
        console.log('Retrieved level from localStorage:', levelJson ? 'Found' : 'Not found');
        if (levelJson) {
            try {
                const levelData = JSON.parse(levelJson);
                console.log('Parsed level data:', levelData.name);
                // Auto-join with a name and create custom room
                const name = isHost ? 'Host' : 'Tester';
                console.log('Emitting join and createCustomRoom...');
                socket.emit('join', name);
                socket.emit('createCustomRoom', levelData);
                localStorage.removeItem('customLevel');
                // Clear URL param
                window.history.replaceState({}, document.title, '/');
                // Hide login screen immediately
                loginScreen.style.display = 'none';
                console.log('Login screen hidden, waiting for customRoomCreated event...');
            } catch (e) {
                console.error('Failed to load level:', e);
            }
        }
    }
}

// ========== Game Loop ==========

function update() {
    if (!isGameActive || !currentLevel) return;

    // Send Input
    const inputs = {
        left: cursors.left.isDown || this.wasd.left.isDown || mobileInputs.left,
        right: cursors.right.isDown || this.wasd.right.isDown || mobileInputs.right,
        jump: cursors.up.isDown || cursors.space.isDown || this.wasd.up.isDown || mobileInputs.jump
    };
    socket.emit('input', inputs);

    // Render
    this.graphics.clear();

    // Draw Platforms
    this.graphics.fillStyle(0x888888);
    for (const platform of currentLevel.platforms) {
        this.graphics.fillRect(platform.x, platform.y, platform.width, platform.height);
    }

    // Draw Buttons
    if (currentLevel.buttons) {
        for (const btn of currentLevel.buttons) {
            const color = btn.pressed ? 0x555555 : parseInt(btn.color.replace('#', '0x'));
            this.graphics.fillStyle(color);
            this.graphics.fillRect(btn.x, btn.y, btn.width, btn.height);
        }
    }

    // Draw Doors
    if (currentLevel.doors) {
        for (const door of currentLevel.doors) {
            if (!door.open) {
                this.graphics.fillStyle(0xaaaaaa);
                this.graphics.fillRect(door.x, door.y, door.width, door.height);
            } else {
                this.graphics.lineStyle(2, 0xaaaaaa);
                this.graphics.strokeRect(door.x, door.y, door.width, door.height);
            }
        }
    }

    // Draw Goal
    if (currentLevel.goal) {
        this.graphics.fillStyle(0xffff00, 0.5);
        this.graphics.fillRect(currentLevel.goal.x, currentLevel.goal.y, currentLevel.goal.width, currentLevel.goal.height);
    }

    // Remove disconnected players' text
    for (const id in this.textObjects) {
        if (!players[id] || players[id].isDead) {
            this.textObjects[id].destroy();
            delete this.textObjects[id];
        }
    }

    // Draw Players
    for (const id in players) {
        const p = players[id];
        if (p.isDead) continue;

        const color = parseInt(p.color.replace('#', '0x'));
        this.graphics.fillStyle(color);
        this.graphics.fillRect(p.x, p.y, 32, 32);

        // Draw Eyes
        // const eyeOffsetX = p.vx > 0 ? 4 : (p.vx < 0 ? -4 : 0);
        // const eyeOffsetX = p.vx > 0 ? 4 : (p.vx < 0 ? -4 : 0);

        // const eyeY = p.y + 8;
        // Draw Eyes
        const eyeOffsetX = p.vx > 0 ? 2 : (p.vx < 0 ? -2 : 0);
        const eyeY = p.y + 8;

        // ---- BLINK (1–2 frames every ~2 seconds)
        const blink = Math.floor(this.time.now / 16) % 120 < 4;

        // ---- EYE SQUASH when moving fast
        const eyeHeight = Math.abs(p.vx) > 1 ? 3 : 4;
        const eyeWidth = 4;

        if (!blink) {
            this.graphics.fillStyle(0xffffff);

            // Left Eye
            this.graphics.fillRect(
                p.x + 8 + eyeOffsetX,
                eyeY + 1,
                eyeWidth,
                eyeHeight
            );

            // Right Eye
            this.graphics.fillRect(
                p.x + 20 + eyeOffsetX,
                eyeY + 1,
                eyeWidth,
                eyeHeight
            );
        }

        // ---- Tiny mouth (optional but works well)
        this.graphics.fillStyle(0x000000);
        this.graphics.fillRect(p.x + 15, p.y + 18, 2, 1);

        // Whites
        // this.graphics.fillStyle(0xffffff);
        // this.graphics.fillRect(p.x + 8 + eyeOffsetX, eyeY + 1, 4, 4);  // Left Eye
        // this.graphics.fillRect(p.x + 20 + eyeOffsetX, eyeY + 1, 4, 4); // Right Eye

        // this.graphics.fillRect(p.x + 15, p.y + 15, 2, 1);
        // this.graphics.fillRect(p.x + 14, p.y + 18, 4, 1);


        // Pupils
        // this.graphics.fillStyle(0x000000);
        // this.graphics.fillRect(p.x + 8 + eyeOffsetX, eyeY + 2, 4, 4); // Left Pupil
        // this.graphics.fillRect(p.x + 20 + eyeOffsetX, eyeY + 2, 4, 4); // Right Pupil

        // Name Tag
        if (!this.textObjects[id]) {
            this.textObjects[id] = this.add.text(p.x, p.y - 20, p.name, { fontSize: '12px', fill: '#fff', align: 'center' });
            this.textObjects[id].setOrigin(0.5, 1);
        }
        this.textObjects[id].setPosition(p.x + 16, p.y - 5);
        this.textObjects[id].setText(p.name);

        // Update Chat Bubble Position
        if (this.chatBubbles && this.chatBubbles[id]) {
            this.chatBubbles[id].setPosition(p.x + 16, p.y - 25);
        }
    }
}
