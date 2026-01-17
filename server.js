const express = require('express');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require("socket.io");
const io = new Server(server);
const path = require('path');

app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

// Game Constants
const TICK_RATE = 60;
const GRAVITY = 0.5;
const JUMP_FORCE = -10;
const MOVEMENT_SPEED = 5;
const PLAYER_SIZE = { width: 32, height: 32 };
const LEVEL_WIDTH = 800;
const LEVEL_HEIGHT = 600;

// Game State
let players = {};
const platforms = [
    { x: 0, y: 550, width: 800, height: 50 }, // Ground
    { x: 200, y: 400, width: 200, height: 20 }, // Platform 1
    { x: 500, y: 300, width: 200, height: 20 }  // Platform 2
];
const goal = { x: 700, y: 250, width: 50, height: 50 };

io.on('connection', (socket) => {
    console.log('a user connected:', socket.id);

    // Initialize player
    players[socket.id] = {
        id: socket.id,
        x: 50 + Math.random() * 100,
        y: 400,
        vx: 0,
        vy: 0,
        color: '#' + Math.floor(Math.random() * 16777215).toString(16),
        inputs: { left: false, right: false, jump: false },
        isGrounded: false
    };

    // Send initial state
    socket.emit('init', { id: socket.id, players, platforms, goal });

    // Handle input
    socket.on('input', (inputs) => {
        if (players[socket.id]) {
            players[socket.id].inputs = inputs;
        }
    });

    socket.on('disconnect', () => {
        console.log('user disconnected:', socket.id);
        delete players[socket.id];
    });

    socket.on('restart', () => {
        resetGame();
        io.emit('restart'); // Notify clients to maybe show an effect or just rely on state update
    });
});

function resetGame() {
    for (const id in players) {
        players[id].x = 50 + Math.random() * 100;
        players[id].y = 400;
        players[id].vx = 0;
        players[id].vy = 0;
        players[id].isGrounded = false;
    }
}

// Physics Loop
setInterval(() => {
    for (const id in players) {
        const player = players[id];

        // Apply Gravity
        player.vy += GRAVITY;

        // Horizontal Movement
        if (player.inputs.left) player.vx = -MOVEMENT_SPEED;
        else if (player.inputs.right) player.vx = MOVEMENT_SPEED;
        else player.vx = 0;

        // Jump
        if (player.inputs.jump && player.isGrounded) {
            player.vy = JUMP_FORCE;
            player.isGrounded = false;
        }

        // Apply Velocity
        player.x += player.vx;
        player.y += player.vy;

        // Collision Detection
        player.isGrounded = false;

        // Keep within bounds
        if (player.x < 0) player.x = 0;
        if (player.x + PLAYER_SIZE.width > LEVEL_WIDTH) player.x = LEVEL_WIDTH - PLAYER_SIZE.width;

        // Platform Collisions
        for (const platform of platforms) {
            if (checkCollision(player, platform)) {
                resolveCollision(player, platform);
            }
        }

        // Player-Player Collisions (Standing on heads)
        for (const otherId in players) {
            if (id !== otherId) {
                const otherPlayer = players[otherId];
                // Simple check: if player is falling onto other player
                if (checkCollision(player, { ...otherPlayer, ...PLAYER_SIZE }) && player.vy > 0 && player.y < otherPlayer.y) {
                    player.y = otherPlayer.y - PLAYER_SIZE.height;
                    player.vy = 0;
                    player.isGrounded = true;
                }
            }
        }
    }

    // Check Win Condition
    let allPlayersInGoal = true;
    const playerIds = Object.keys(players);
    if (playerIds.length === 0) allPlayersInGoal = false;

    for (const id of playerIds) {
        if (!checkCollision(players[id], goal)) {
            allPlayersInGoal = false;
            break;
        }
    }

    io.emit('state', { players, allPlayersInGoal });

}, 1000 / TICK_RATE);

function checkCollision(rect1, rect2) {
    const r1w = rect1.width || PLAYER_SIZE.width;
    const r1h = rect1.height || PLAYER_SIZE.height;
    const r2w = rect2.width || PLAYER_SIZE.width; // Fallback for players
    const r2h = rect2.height || PLAYER_SIZE.height;

    return (
        rect1.x < rect2.x + r2w &&
        rect1.x + r1w > rect2.x &&
        rect1.y < rect2.y + r2h &&
        rect1.y + r1h > rect2.y
    );
}

function resolveCollision(player, platform) {
    // Calculate overlap
    const pRight = player.x + PLAYER_SIZE.width;
    const pBottom = player.y + PLAYER_SIZE.height;
    const platRight = platform.x + platform.width;
    const platBottom = platform.y + platform.height;

    const overlapX = Math.min(pRight - platform.x, platRight - player.x);
    const overlapY = Math.min(pBottom - platform.y, platBottom - player.y);

    if (overlapX < overlapY) {
        // Horizontal collision
        if (player.x < platform.x) player.x -= overlapX;
        else player.x += overlapX;
        player.vx = 0;
    } else {
        // Vertical collision
        if (player.y < platform.y) {
            player.y -= overlapY;
            player.vy = 0;
            player.isGrounded = true;
        } else {
            player.y += overlapY;
            player.vy = 0;
        }
    }
}

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
