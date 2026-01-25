const socket = io();

const config = {
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    parent: 'game-container',
    backgroundColor: '#333',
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

// UI Elements
const loginScreen = document.getElementById('login-screen');
const lobbyScreen = document.getElementById('lobby-screen');
const gameContainer = document.getElementById('game-container');
const playerList = document.getElementById('player-list');
const readyBtn = document.getElementById('ready-btn');
const joinBtn = document.getElementById('join-btn');
const usernameInput = document.getElementById('username');
const timerDiv = document.getElementById('timer');
const levelNameDiv = document.getElementById('level-name');
const restartBtn = document.getElementById('restart-btn');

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
    btn.addEventListener('touchstart', start);
    btn.addEventListener('mouseup', end);
    btn.addEventListener('touchend', end);
    btn.addEventListener('mouseleave', end);
};

if (btnLeft && btnRight && btnJump) {
    addTouchEvents(btnLeft, 'left');
    addTouchEvents(btnRight, 'right');
    addTouchEvents(btnJump, 'jump');
}

// Login Logic
joinBtn.addEventListener('click', () => {
    const name = usernameInput.value;
    if (name) {
        socket.emit('join', name);
        loginScreen.style.display = 'none';
        lobbyScreen.style.display = 'block';
    }
});

// Ready Logic
readyBtn.addEventListener('click', () => {
    socket.emit('ready');
});

restartBtn.addEventListener('click', () => {
    socket.emit('restart');
});

function preload() {
    // No assets
}

function create() {
    const self = this;
    this.graphics = this.add.graphics();
    this.textObjects = {}; // Store text objects for names

    socket.on('connect', () => {
        myId = socket.id;
    });

    socket.on('init', (data) => {
        players = data.players;
        updateLobbyUI();
    });

    socket.on('playerUpdate', (updatedPlayers) => {
        players = updatedPlayers;
        updateLobbyUI();
    });

    socket.on('gameStart', (data) => {
        lobbyScreen.style.display = 'none';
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
        gameContainer.style.display = 'none';
        timerDiv.style.display = 'none';
        levelNameDiv.style.display = 'none';
        restartBtn.style.display = 'none';
        lobbyScreen.style.display = 'block';
        updateLobbyUI();
    });

    socket.on('state', (gameState) => {
        if (!isGameActive) return;
        players = gameState.players;
        currentLevel = gameState.currentLevel;

        // Update Timer UI
        if (gameState.levelTimer > 0) {
            timerDiv.innerText = Math.ceil(gameState.levelTimer);
        } else {
            timerDiv.innerText = "";
        }

        if (currentLevel) {
            levelNameDiv.innerText = currentLevel.name;
        }
    });

    cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.W,
        left: Phaser.Input.Keyboard.KeyCodes.A,
        down: Phaser.Input.Keyboard.KeyCodes.S,
        right: Phaser.Input.Keyboard.KeyCodes.D
    });
}

function updateLobbyUI() {
    playerList.innerHTML = '';
    for (const id in players) {
        const p = players[id];
        const li = document.createElement('li');
        li.innerText = `${p.name} ${p.isReady ? '(READY)' : ''}`;
        if (p.isReady) li.classList.add('ready-status');
        playerList.appendChild(li);

        if (id === myId) {
            readyBtn.innerText = p.isReady ? "Unready" : "Ready Up";
            readyBtn.className = p.isReady ? "not-ready" : "ready";
        }
    }
}

function update() {
    if (!isGameActive || !currentLevel) return;

    // 1. Send Input
    const inputs = {
        left: cursors.left.isDown || this.wasd.left.isDown || mobileInputs.left,
        right: cursors.right.isDown || this.wasd.right.isDown || mobileInputs.right,
        jump: cursors.up.isDown || cursors.space.isDown || this.wasd.up.isDown || mobileInputs.jump
    };
    socket.emit('input', inputs);

    // 2. Render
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
                this.graphics.fillStyle(0xaaaaaa); // Closed door color
                this.graphics.fillRect(door.x, door.y, door.width, door.height);
            } else {
                // Open door (maybe draw outline?)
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

    // Draw Players
    // First remove old text objects that are no longer needed
    // (Optimization: Reuse text objects, but for MVP just recreate or simple management)
    // Actually, let's just draw text using graphics or Phaser Text. 
    // Since `update` runs every frame, creating new Text objects is bad.
    // We'll manage a pool or just update existing ones.

    // Simple approach: Clear all text and redraw (inefficient but works for small player count)
    // Better: We need to manage `this.textObjects` map.

    const activeIds = Object.keys(players);

    // Remove disconnected players' text
    for (const id in this.textObjects) {
        if (!players[id] || players[id].isDead) {
            this.textObjects[id].destroy();
            delete this.textObjects[id];
        }
    }

    for (const id in players) {
        const p = players[id];
        if (p.isDead) continue;

        const color = parseInt(p.color.replace('#', '0x'));
        this.graphics.fillStyle(color);
        this.graphics.fillRect(p.x, p.y, 32, 32);

        // Name Tag
        if (!this.textObjects[id]) {
            this.textObjects[id] = this.add.text(p.x, p.y - 20, p.name, { fontSize: '12px', fill: '#fff', align: 'center' });
            this.textObjects[id].setOrigin(0.5, 1);
        }
        this.textObjects[id].setPosition(p.x + 16, p.y - 5);
        this.textObjects[id].setText(p.name);
    }
}
