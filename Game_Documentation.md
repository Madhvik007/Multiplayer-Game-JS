# Multiplayer Co-op Platformer - Game Design & Technical Documentation

## 1. Introduction
**Title:** Multiplayer Co-op Platformer
**Genre:** 2D Cooperative Puzzle Platformer
**Platform:** Web Browser
**Players:** 2-8 Simultaneous Players
This project is a real-time multiplayer game where players must work together to solve puzzles and reach the goal. It emphasizes cooperation over competition, with mechanics designed to force player interaction.

## 2. Controls

### Desktop
- **Move Left:** A or Left Arrow
- **Move Right:** D or Right Arrow
- **Jump:** W, Up Arrow, or Space

### Mobile
- **Move Left:** On-screen Left Arrow Button
- **Move Right:** On-screen Right Arrow Button
- **Jump:** On-screen Up Arrow Button
- *Note: Mobile controls appear automatically on screens narrower than 800px.*

## 3. Gameplay Mechanics

### Core Movement
- **Run:** Left/Right movement using Arrow Keys or WASD.
- **Jump:** Vertical jump using Up Arrow, W, or Spacebar.
- **Physics:** Server-side simulated gravity and collision detection.

### Cooperative Features
- **Player Stacking:** Players are solid objects to each other. They can stand on each other's heads to reach high ledges.
- **Shared Goal:** All players must be inside the goal zone simultaneously to complete the level.

### Interactive Elements
- **Buttons:**
  - **Red Buttons:** Typically trigger doors or traps.
  - **Green Buttons:** Often used for bridges or positive actions.
  - **Yellow Buttons:** Timed or temporary triggers.
  - **Logic:** Buttons remain pressed only while a player is standing on them (unless latched, but currently momentary).
- **Doors/Bridges:**
  - **Solid Doors:** Block progress until opened.
  - **Bridges:** Appear/disappear based on switch state.
  - **Logic:** Can require one or ALL connected buttons to be pressed.

## 4. Level Design

### Level 1: Trust
- **Theme:** Introduction to cooperation.
- **Layout:** A simple room with a locked door blocking the goal.
- **Puzzle:** Two buttons are placed on opposite sides of the map. Both must be held down simultaneously by different players to open the door.

### Level 2: Sacrifice
- **Theme:** One for the team.
- **Layout:** A gap that cannot be jumped.
- **Puzzle:** A bridge is controlled by a switch located on a high platform. One player must stay behind to hold the switch, allowing others to cross. (Note: In the current prototype, everyone must reach the goal, so the "sacrifice" player might need a way to catch up or the bridge stays latched - *Design TBD for final polish*).

### Level 3: Stack
- **Theme:** Verticality.
- **Layout:** A high wall with no platforms.
- **Puzzle:** Players must stack on top of each other to reach the high ledge.

### Level 4: Chaos
- **Theme:** Pressure.
- **Layout:** A level with a countdown timer.
- **Puzzle:** Players must navigate obstacles quickly. If the timer runs out, the level resets. Falling off the map also resets the level for everyone.

### Level 5: Finale
- **Theme:** Mastery.
- **Layout:** Combines buttons, doors, and platforming.
- **Puzzle:** Requires coordination of all learned mechanics.

## 5. Technical Architecture

### Tech Stack
- **Server:** Node.js
- **Real-time Communication:** Socket.io (WebSockets)
- **Client Rendering:** Phaser.js (HTML5 Canvas)
- **Physics:** Custom server-side AABB (Axis-Aligned Bounding Box) physics engine.

### Architecture Overview
- **Server-Authoritative:** The server maintains the true state of the game (positions, velocity, object states).
- **Client-Side Prediction:** None (for MVP). Clients send inputs, Server sends state, Clients render state.
- **Tick Rate:** 60 Hz.

### Data Flow
1. **Input:** Client sends `{ left, right, jump }` to Server.
2. **Simulation:** Server applies gravity, velocity, and resolves collisions.
3. **Broadcast:** Server sends `{ players, currentLevel, timer }` to all Clients.
4. **Render:** Client clears canvas and draws the new state.

## 6. Installation & Setup

### Prerequisites
- Node.js (v14+ recommended)
- NPM (Node Package Manager)

### Steps
1. **Clone/Download** the repository.
2. Open a terminal in the project folder.
3. Run `npm install` to install dependencies (`express`, `socket.io`).
4. Run `node server.js` to start the server.
5. Open `http://localhost:3000` in your web browser.
