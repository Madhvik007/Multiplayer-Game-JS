# Multiplayer Co-op Platformer

A simple real-time multiplayer 2D co-op platformer using Node.js, Socket.io, and Phaser.js.

## Prerequisites

- Node.js installed.

## Installation

1. Open a terminal in the project directory.
2. Run `npm install` to install dependencies.

## Running the Server

1. Run `node server.js` to start the game server.
2. The server will start on port 3000 (default).

## Playing the Game

1. Open your web browser and navigate to `http://localhost:3000`.
2. Open multiple tabs or use different devices on the same network to simulate multiple players.
3. **Controls**:
    - Arrow Keys or WASD to move and jump.
    - **Goal**: All players must reach the yellow goal area to win.
    - **Restart**: Click the "Restart Level" button to reset player positions.

## Features

- Real-time multiplayer movement.
- Server-side physics (gravity, collisions).
- Cooperative gameplay (standing on heads).
- Win condition check.
