const express = require('express');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require("socket.io");
const io = new Server(server);
const path = require('path');
const fs = require('fs');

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

// Load Levels
const levels = [];
const levelsDir = path.join(__dirname, 'levels');
if (fs.existsSync(levelsDir)) {
    fs.readdirSync(levelsDir).forEach(file => {
        if (file.endsWith('.js')) {
            levels.push(require(path.join(levelsDir, file)));
        }
    });
    levels.sort((a, b) => a.id - b.id);
}

// Game State
let players = {};
let currentLevelIndex = -1; // -1 = Lobby
let currentLevel = null;
let levelTimer = 0;
let gameActive = false;

io.on('connection', (socket) => {
    console.log('a user connected:', socket.id);

    // Initialize player (Lobby State)
    players[socket.id] = {
        id: socket.id,
        name: "Player " + socket.id.substr(0, 4),
        x: 0, y: 0, vx: 0, vy: 0,
        color: '#' + Math.floor(Math.random() * 16777215).toString(16),
        inputs: { left: false, right: false, jump: false },
        isGrounded: false,
        isReady: false,
        isDead: false
    };

    // Send initial state
    socket.emit('init', {
        id: socket.id,
        players,
        currentLevelIndex,
        currentLevel,
        levelsCount: levels.length
    });

    socket.on('join', (name) => {
        if (players[socket.id]) {
            players[socket.id].name = name.substring(0, 12) || "Player";
            io.emit('playerUpdate', players);
        }
    });

    socket.on('ready', () => {
        if (players[socket.id]) {
            players[socket.id].isReady = !players[socket.id].isReady;
            io.emit('playerUpdate', players);
            checkStartGame();
        }
    });

    // Handle input
    socket.on('input', (inputs) => {
        if (players[socket.id] && !players[socket.id].isDead) {
            players[socket.id].inputs = inputs;
        }
    });

    socket.on('disconnect', () => {
        console.log('user disconnected:', socket.id);
        delete players[socket.id];
        io.emit('playerUpdate', players);
        // If game is active and no players, reset?
        if (Object.keys(players).length === 0) {
            resetToLobby();
        }
    });

    socket.on('restart', () => {
        if (gameActive) {
            resetLevel();
            io.emit('restart');
        }
    });
});

function checkStartGame() {
    const playerIds = Object.keys(players);
    if (playerIds.length < 1) return; // Need at least 1 player (dev mode)

    const allReady = playerIds.every(id => players[id].isReady);
    if (allReady && currentLevelIndex === -1) {
        startGame();
    }
}

function startGame() {
    currentLevelIndex = 0;
    loadLevel(currentLevelIndex);
    gameActive = true;
    io.emit('gameStart', { currentLevelIndex, currentLevel });
}

function loadLevel(index) {
    if (index >= levels.length) {
        // Game Won
        io.emit('gameComplete');
        setTimeout(resetToLobby, 5000);
        return;
    }

    currentLevelIndex = index;
    // Deep copy level data to avoid mutating original
    currentLevel = JSON.parse(JSON.stringify(levels[index]));

    // Initialize Timer
    levelTimer = currentLevel.timer ? currentLevel.timer : -1;

    // Reset Players
    for (const id in players) {
        respawnPlayer(players[id]);
    }

    io.emit('levelChange', currentLevel);
}

function respawnPlayer(player) {
    if (!currentLevel) return;
    player.x = currentLevel.spawn.x + Math.random() * 50;
    player.y = currentLevel.spawn.y;
    player.vx = 0;
    player.vy = 0;
    player.isGrounded = false;
    player.isDead = false;
}

function resetLevel() {
    if (!currentLevel) return;
    // Reset interactive objects
    const originalLevel = levels[currentLevelIndex];
    currentLevel.buttons = JSON.parse(JSON.stringify(originalLevel.buttons || []));
    currentLevel.doors = JSON.parse(JSON.stringify(originalLevel.doors || []));
    levelTimer = currentLevel.timer ? currentLevel.timer : -1;

    for (const id in players) {
        respawnPlayer(players[id]);
    }
}

function resetToLobby() {
    currentLevelIndex = -1;
    currentLevel = null;
    gameActive = false;
    for (const id in players) {
        players[id].isReady = false;
        players[id].isDead = false;
    }
    io.emit('lobbyReset', players);
}

// Physics Loop
setInterval(() => {
    if (!gameActive || !currentLevel) return;

    // Timer Logic
    if (levelTimer > 0) {
        levelTimer -= 1 / TICK_RATE;
        if (levelTimer <= 0) {
            resetLevel();
            io.emit('restart'); // Time's up!
            return;
        }
    }

    // Update Buttons
    if (currentLevel.buttons) {
        currentLevel.buttons.forEach(btn => {
            let pressed = false;
            for (const id in players) {
                const p = players[id];
                if (!p.isDead && checkCollision(p, btn)) {
                    pressed = true;
                    break;
                }
            }
            btn.pressed = pressed;
        });
    }

    // Update Doors
    if (currentLevel.doors) {
        currentLevel.doors.forEach(door => {
            let triggered = false;
            if (door.triggerIds) {
                const activeTriggers = door.triggerIds.filter(tid => {
                    const btn = currentLevel.buttons.find(b => b.id === tid);
                    return btn && btn.pressed;
                });

                if (door.reqAll) {
                    triggered = activeTriggers.length === door.triggerIds.length;
                } else {
                    triggered = activeTriggers.length > 0;
                }
            }

            if (door.invert) {
                door.open = !triggered;
            } else {
                door.open = triggered;
            }
        });
    }

    for (const id in players) {
        const player = players[id];
        if (player.isDead) continue;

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

        // Keep within bounds (Death if fall out)
        if (player.y > LEVEL_HEIGHT + 100) {
            player.isDead = true;
            if (currentLevel.name === "Chaos") {
                resetLevel();
                io.emit('restart');
                return;
            } else {
                respawnPlayer(player);
            }
        }
        if (player.x < 0) player.x = 0;
        if (player.x + PLAYER_SIZE.width > LEVEL_WIDTH) player.x = LEVEL_WIDTH - PLAYER_SIZE.width;

        // Platform Collisions
        for (const platform of currentLevel.platforms) {
            if (checkCollision(player, platform)) {
                resolveCollision(player, platform);
            }
        }

        // Door Collisions (Only if NOT open/passable)
        if (currentLevel.doors) {
            for (const door of currentLevel.doors) {
                if (!door.open) { // Closed = Solid
                    if (checkCollision(player, door)) {
                        resolveCollision(player, door);
                    }
                }
            }
        }

        // Player-Player Collisions (Standing on heads)
        for (const otherId in players) {
            if (id !== otherId) {
                const otherPlayer = players[otherId];
                if (otherPlayer.isDead) continue;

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
        if (players[id].isDead || !checkCollision(players[id], currentLevel.goal)) {
            allPlayersInGoal = false;
            break;
        }
    }

    if (allPlayersInGoal) {
        loadLevel(currentLevelIndex + 1);
    }

    io.emit('state', { players, currentLevel, levelTimer });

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
