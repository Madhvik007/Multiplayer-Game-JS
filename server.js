const express = require('express');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require("socket.io");
const io = new Server(server);
const path = require('path');
const fs = require('fs');

// Disable caching for development
app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    next();
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

const PORT = process.env.PORT || 3000;

// Game Constants
const TICK_RATE = 60;
const GRAVITY = 0.5;
const JUMP_FORCE = -10;
const MOVEMENT_SPEED = 5;
const PLAYER_SIZE = { width: 32, height: 32 };
const LEVEL_WIDTH = 800;
const LEVEL_HEIGHT = 600;

// Load Built-in Levels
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

// ============================================
// Room-based Game State Management
// ============================================

// Main lobby/game state (original behavior)
const mainRoom = {
    id: 'main',
    players: {},
    currentLevelIndex: -1, // -1 = Lobby
    currentLevel: null,
    levelTimer: 0,
    gameActive: false,
    isCustom: false
};

// Custom rooms for user-created levels
const customRooms = {};

// Player to room mapping
const playerRooms = {};

// Generate unique room code
function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    // Ensure uniqueness
    if (customRooms[code]) return generateRoomCode();
    return code;
}

// Get room by code (or main room)
function getRoom(roomId) {
    if (roomId === 'main') return mainRoom;
    return customRooms[roomId];
}

// Get player's current room
function getPlayerRoom(socketId) {
    const roomId = playerRooms[socketId] || 'main';
    return getRoom(roomId);
}

// ============================================
// Socket.IO Connection Handling
// ============================================

io.on('connection', (socket) => {
    console.log('a user connected:', socket.id);

    // Initialize player in main lobby
    const player = {
        id: socket.id,
        name: "Player " + socket.id.substr(0, 4),
        x: 0, y: 0, vx: 0, vy: 0,
        color: '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0'),
        inputs: { left: false, right: false, jump: false },
        isGrounded: false,
        isReady: false,
        isDead: false,
        lastActivity: Date.now()
    };

    mainRoom.players[socket.id] = player;
    playerRooms[socket.id] = 'main';

    // Send initial state
    socket.emit('init', {
        id: socket.id,
        players: mainRoom.players,
        currentLevelIndex: mainRoom.currentLevelIndex,
        currentLevel: mainRoom.currentLevel,
        levelsCount: levels.length,
        roomId: 'main'
    });

    // ========== Main Game Events ==========

    socket.on('join', (name) => {
        const room = getPlayerRoom(socket.id);
        if (room && room.players[socket.id]) {
            room.players[socket.id].name = name.substring(0, 12) || "Player";
            room.players[socket.id].lastActivity = Date.now();
            emitToRoom(room, 'playerUpdate', room.players);
        }
    });

    socket.on('ready', () => {
        const room = getPlayerRoom(socket.id);
        if (room && room.players[socket.id]) {
            room.players[socket.id].isReady = !room.players[socket.id].isReady;
            room.players[socket.id].lastActivity = Date.now();
            emitToRoom(room, 'playerUpdate', room.players);
            checkStartGame(room);
        }
    });

    socket.on('input', (inputs) => {
        const room = getPlayerRoom(socket.id);
        if (room && room.players[socket.id] && !room.players[socket.id].isDead) {
            room.players[socket.id].inputs = inputs;
            room.players[socket.id].lastActivity = Date.now();
        }
    });

    socket.on('restart', () => {
        const room = getPlayerRoom(socket.id);
        if (room && room.gameActive) {
            resetLevel(room);
            emitToRoom(room, 'restart');
        }
    });

    socket.on('chatMessage', (message) => {
        const room = getPlayerRoom(socket.id);
        if (room && room.players[socket.id]) {
            const player = room.players[socket.id];
            // Broadcast to room
            emitToRoom(room, 'chatMessage', {
                senderId: socket.id,
                senderName: player.name,
                text: message.substring(0, 200), // Limit length
                timestamp: Date.now()
            });
            player.lastActivity = Date.now();
        }
    });

    // ========== Custom Room Events ==========

    socket.on('createCustomRoom', (levelData) => {
        // Validate level data
        if (!levelData || !levelData.spawn || !levelData.goal || !levelData.platforms) {
            socket.emit('customRoomError', { message: 'Invalid level data' });
            return;
        }

        // Leave current room first
        leaveCurrentRoom(socket);

        // Create new custom room
        const roomCode = generateRoomCode();
        const customRoom = {
            id: roomCode,
            players: {},
            currentLevelIndex: 0,
            currentLevel: JSON.parse(JSON.stringify(levelData)),
            originalLevel: JSON.parse(JSON.stringify(levelData)),
            levelTimer: levelData.timer || -1,
            gameActive: false,
            isCustom: true,
            hostId: socket.id
        };

        customRooms[roomCode] = customRoom;

        // Add player to custom room
        const newPlayer = { ...player };
        newPlayer.isReady = false;
        customRoom.players[socket.id] = newPlayer;
        playerRooms[socket.id] = roomCode;

        socket.join(roomCode);

        socket.emit('customRoomCreated', {
            roomCode,
            levelData: customRoom.currentLevel,
            players: customRoom.players
        });

        console.log(`Custom room created: ${roomCode} by ${socket.id}`);
        console.log('Emitting customRoomCreated with code:', roomCode);
    });

    socket.on('joinCustomRoom', (roomCode) => {
        const code = roomCode.toUpperCase().trim();
        const customRoom = customRooms[code];

        if (!customRoom) {
            socket.emit('customRoomError', { message: 'Room not found' });
            return;
        }

        if (customRoom.gameActive) {
            socket.emit('customRoomError', { message: 'Game already in progress' });
            return;
        }

        // Leave current room first
        leaveCurrentRoom(socket);

        // Join the custom room
        const newPlayer = {
            id: socket.id,
            name: player.name,
            x: 0, y: 0, vx: 0, vy: 0,
            color: player.color,
            inputs: { left: false, right: false, jump: false },
            isGrounded: false,
            isReady: false,
            isDead: false
        };

        customRoom.players[socket.id] = newPlayer;
        playerRooms[socket.id] = code;

        socket.join(code);

        socket.emit('customRoomJoined', {
            roomCode: code,
            levelData: customRoom.currentLevel,
            players: customRoom.players,
            hostId: customRoom.hostId
        });

        emitToRoom(customRoom, 'playerUpdate', customRoom.players);

        console.log(`Player ${socket.id} joined room: ${code}`);
    });

    socket.on('leaveCustomRoom', () => {
        leaveCurrentRoom(socket);

        // Rejoin main room
        const newPlayer = {
            id: socket.id,
            name: player.name,
            x: 0, y: 0, vx: 0, vy: 0,
            color: player.color,
            inputs: { left: false, right: false, jump: false },
            isGrounded: false,
            isReady: false,
            isDead: false
        };

        mainRoom.players[socket.id] = newPlayer;
        playerRooms[socket.id] = 'main';

        socket.emit('returnedToMain', {
            players: mainRoom.players,
            currentLevelIndex: mainRoom.currentLevelIndex,
            currentLevel: mainRoom.currentLevel,
            levelsCount: levels.length
        });

        io.emit('playerUpdate', mainRoom.players);
    });

    // ========== Disconnect ==========

    socket.on('disconnect', () => {
        console.log('user disconnected:', socket.id);

        leaveCurrentRoom(socket);
        delete playerRooms[socket.id];

        // Also remove from main room if present
        if (mainRoom.players[socket.id]) {
            delete mainRoom.players[socket.id];
            io.emit('playerUpdate', mainRoom.players);

            if (Object.keys(mainRoom.players).length === 0) {
                resetToLobby(mainRoom);
            }
        }
    });
});

// ============================================
// Helper Functions
// ============================================

function leaveCurrentRoom(socket) {
    const currentRoomId = playerRooms[socket.id];

    if (currentRoomId && currentRoomId !== 'main') {
        const room = customRooms[currentRoomId];
        if (room) {
            delete room.players[socket.id];
            socket.leave(currentRoomId);

            // If room is empty, delete it
            if (Object.keys(room.players).length === 0) {
                delete customRooms[currentRoomId];
                console.log(`Custom room deleted: ${currentRoomId}`);
            } else {
                // If host left, assign new host
                if (room.hostId === socket.id) {
                    room.hostId = Object.keys(room.players)[0];
                    emitToRoom(room, 'hostChanged', { hostId: room.hostId });
                }
                emitToRoom(room, 'playerUpdate', room.players);
            }
        }
    } else if (currentRoomId === 'main') {
        delete mainRoom.players[socket.id];
    }
}

function emitToRoom(room, event, data) {
    if (room.id === 'main') {
        io.emit(event, data);
    } else {
        io.to(room.id).emit(event, data);
    }
}

function checkStartGame(room) {
    const playerIds = Object.keys(room.players);
    if (playerIds.length < 1) return;

    const allReady = playerIds.every(id => room.players[id].isReady);

    if (allReady && !room.gameActive) {
        if (room.isCustom) {
            // Start custom level game
            startCustomGame(room);
        } else if (room.currentLevelIndex === -1) {
            // Start main campaign
            startGame(room);
        }
    }
}

function startGame(room) {
    room.currentLevelIndex = 0;
    loadLevel(room, room.currentLevelIndex);
    room.gameActive = true;
    emitToRoom(room, 'gameStart', {
        currentLevelIndex: room.currentLevelIndex,
        currentLevel: room.currentLevel
    });
}

function startCustomGame(room) {
    // Reset the custom level to original state
    room.currentLevel = JSON.parse(JSON.stringify(room.originalLevel));
    room.levelTimer = room.currentLevel.timer || -1;
    room.gameActive = true;

    // Reset players
    for (const id in room.players) {
        respawnPlayer(room.players[id], room);
    }

    emitToRoom(room, 'gameStart', {
        currentLevelIndex: 0,
        currentLevel: room.currentLevel,
        isCustom: true
    });
}

function loadLevel(room, index) {
    if (index >= levels.length) {
        // Game Won
        emitToRoom(room, 'gameComplete');
        setTimeout(() => resetToLobby(room), 5000);
        return;
    }

    room.currentLevelIndex = index;
    room.currentLevel = JSON.parse(JSON.stringify(levels[index]));
    room.levelTimer = room.currentLevel.timer ? room.currentLevel.timer : -1;

    for (const id in room.players) {
        respawnPlayer(room.players[id], room);
    }

    emitToRoom(room, 'levelChange', room.currentLevel);
}

function respawnPlayer(player, room) {
    if (!room.currentLevel) return;
    player.x = room.currentLevel.spawn.x + Math.random() * 50;
    player.y = room.currentLevel.spawn.y;
    player.vx = 0;
    player.vy = 0;
    player.isGrounded = false;
    player.isDead = false;
}

function resetLevel(room) {
    if (!room.currentLevel) return;

    if (room.isCustom) {
        // Reset custom level
        room.currentLevel = JSON.parse(JSON.stringify(room.originalLevel));
    } else {
        // Reset built-in level
        const originalLevel = levels[room.currentLevelIndex];
        room.currentLevel.buttons = JSON.parse(JSON.stringify(originalLevel.buttons || []));
        room.currentLevel.doors = JSON.parse(JSON.stringify(originalLevel.doors || []));
    }

    room.levelTimer = room.currentLevel.timer ? room.currentLevel.timer : -1;

    for (const id in room.players) {
        respawnPlayer(room.players[id], room);
    }
}

function resetToLobby(room) {
    room.currentLevelIndex = -1;
    room.currentLevel = null;
    room.gameActive = false;

    for (const id in room.players) {
        room.players[id].isReady = false;
        room.players[id].isDead = false;
    }

    emitToRoom(room, 'lobbyReset', room.players);
}

// ============================================
// Physics Loop - Handles All Rooms
// ============================================

setInterval(() => {
    // Update main room
    if (mainRoom.gameActive && mainRoom.currentLevel) {
        updateRoom(mainRoom);
    }

    // Update all custom rooms
    for (const roomId in customRooms) {
        const room = customRooms[roomId];
        if (room.gameActive && room.currentLevel) {
            updateRoom(room);
        }
    }
}, 1000 / TICK_RATE);

// ============================================
// Inactivity Check Loop
// ============================================

const INACTIVITY_TIMEOUT = 60 * 1000; // 1 minute

setInterval(() => {
    const now = Date.now();

    // Check main room
    for (const id in mainRoom.players) {
        const player = mainRoom.players[id];
        if (now - player.lastActivity > INACTIVITY_TIMEOUT) {
            console.log(`Disconnecting inactive player: ${id}`);
            const socket = io.sockets.sockets.get(id);
            if (socket) socket.disconnect(true);

            // Cleanup is handled by disconnect event handler
        }
    }

    // Check custom rooms
    for (const roomId in customRooms) {
        const room = customRooms[roomId];
        for (const id in room.players) {
            const player = room.players[id];
            if (now - player.lastActivity > INACTIVITY_TIMEOUT) {
                console.log(`Disconnecting inactive player from custom room: ${id}`);
                const socket = io.sockets.sockets.get(id);
                if (socket) socket.disconnect(true);
            }
        }
    }
}, 10000); // Check every 10 seconds

function updateRoom(room) {
    const players = room.players;
    const currentLevel = room.currentLevel;

    // Timer Logic
    if (room.levelTimer > 0) {
        room.levelTimer -= 1 / TICK_RATE;
        if (room.levelTimer <= 0) {
            resetLevel(room);
            emitToRoom(room, 'restart');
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

    // Update Players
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
            emitToRoom(room, 'playerJump', { playerId: id });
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
                resetLevel(room);
                emitToRoom(room, 'restart');
                return;
            } else {
                respawnPlayer(player, room);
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
                if (!door.open) {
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
        if (room.isCustom) {
            // Custom level complete - return to lobby
            emitToRoom(room, 'customLevelComplete');
            setTimeout(() => resetToLobby(room), 3000);
        } else {
            loadLevel(room, room.currentLevelIndex + 1);
        }
    }

    emitToRoom(room, 'state', { players, currentLevel, levelTimer: room.levelTimer });
}

function checkCollision(rect1, rect2) {
    const r1w = rect1.width || PLAYER_SIZE.width;
    const r1h = rect1.height || PLAYER_SIZE.height;
    const r2w = rect2.width || PLAYER_SIZE.width;
    const r2h = rect2.height || PLAYER_SIZE.height;

    return (
        rect1.x < rect2.x + r2w &&
        rect1.x + r1w > rect2.x &&
        rect1.y < rect2.y + r2h &&
        rect1.y + r1h > rect2.y
    );
}

function resolveCollision(player, platform) {
    const pRight = player.x + PLAYER_SIZE.width;
    const pBottom = player.y + PLAYER_SIZE.height;
    const platRight = platform.x + platform.width;
    const platBottom = platform.y + platform.height;

    const overlapX = Math.min(pRight - platform.x, platRight - player.x);
    const overlapY = Math.min(pBottom - platform.y, platBottom - player.y);

    if (overlapX < overlapY) {
        if (player.x < platform.x) player.x -= overlapX;
        else player.x += overlapX;
        player.vx = 0;
    } else {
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
