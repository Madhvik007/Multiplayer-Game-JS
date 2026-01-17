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
let platforms = [];
let goal = null;
let cursors;
let myId = null;
let statusText;

function preload() {
    // No assets to load for MVP, using graphics
}

function create() {
    const self = this;
    this.graphics = this.add.graphics();

    statusText = this.add.text(10, 10, 'Connecting...', { fontSize: '16px', fill: '#fff' });

    socket.on('connect', () => {
        myId = socket.id;
        statusText.setText('Connected. Waiting for players...');
    });

    socket.on('init', (data) => {
        // Setup initial state
        platforms = data.platforms;
        goal = data.goal;
    });

    socket.on('state', (gameState) => {
        players = gameState.players;
        if (gameState.allPlayersInGoal) {
            statusText.setText('LEVEL COMPLETE! All players reached the goal.');
            statusText.setColor('#0f0');
        } else {
            statusText.setText('Reach the goal together!');
            statusText.setColor('#fff');
        }
    });

    cursors = this.input.keyboard.createCursorKeys();

    document.getElementById('restart-btn').addEventListener('click', () => {
        socket.emit('restart');
    });
}

function update() {
    // 1. Send Input
    const inputs = {
        left: cursors.left.isDown,
        right: cursors.right.isDown,
        jump: cursors.up.isDown || cursors.space.isDown
    };
    socket.emit('input', inputs);

    // 2. Render
    this.graphics.clear();

    // Draw Platforms
    this.graphics.fillStyle(0x888888);
    for (const platform of platforms) {
        this.graphics.fillRect(platform.x, platform.y, platform.width, platform.height);
    }

    // Draw Goal
    if (goal) {
        this.graphics.fillStyle(0xffff00, 0.5);
        this.graphics.fillRect(goal.x, goal.y, goal.width, goal.height);
    }

    // Draw Players
    for (const id in players) {
        const p = players[id];
        const color = parseInt(p.color.replace('#', '0x'));
        this.graphics.fillStyle(color);
        this.graphics.fillRect(p.x, p.y, 32, 32); // Hardcoded size for MVP

        // Draw ID (optional, maybe too cluttered)
        // const text = this.add.text(p.x, p.y - 20, id.substr(0,4), { fontSize: '10px', fill: '#fff' });
        // Note: Creating text objects in update loop is bad for performance. 
        // For MVP graphics rendering is fine.
    }
}
