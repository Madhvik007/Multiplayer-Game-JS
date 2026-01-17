module.exports = {
    id: 4,
    name: "Chaos",
    spawn: { x: 400, y: 500 },
    timer: 60, // 60 seconds
    platforms: [
        { x: 0, y: 550, width: 800, height: 50 }, // Ground
        { x: 0, y: 0, width: 50, height: 600 },   // Left Wall
        { x: 750, y: 0, width: 50, height: 600 }, // Right Wall
        { x: 100, y: 400, width: 100, height: 20 },
        { x: 600, y: 400, width: 100, height: 20 },
        { x: 350, y: 250, width: 100, height: 20 },
    ],
    buttons: [
        { id: 'btn1', x: 140, y: 390, width: 20, height: 10, pressed: false, color: '#ffff00' },
        { id: 'btn2', x: 640, y: 390, width: 20, height: 10, pressed: false, color: '#ffff00' },
        { id: 'btn3', x: 390, y: 240, width: 20, height: 10, pressed: false, color: '#ffff00' }
    ],
    doors: [
        { id: 'door1', x: 0, y: 0, width: 800, height: 20, open: false, triggerIds: ['btn1', 'btn2', 'btn3'], reqAll: true }
        // Dummy door or maybe a ceiling that crushes? 
        // Let's make it simple: Goal is blocked by a door.
        // Actually, let's make the goal blocked.
    ],
    // Overwriting door to be blocking goal
    doors: [
        { id: 'finalDoor', x: 350, y: 100, width: 100, height: 20, open: false, triggerIds: ['btn1', 'btn2', 'btn3'], reqAll: true }
    ],
    goal: { x: 375, y: 40, width: 50, height: 50 }
};
