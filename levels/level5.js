module.exports = {
    id: 5,
    name: "Finale",
    spawn: { x: 50, y: 500 },
    platforms: [
        { x: 0, y: 550, width: 800, height: 50 }, // Ground
        { x: 0, y: 0, width: 50, height: 600 },   // Left Wall
        { x: 750, y: 0, width: 50, height: 600 }, // Right Wall
        { x: 200, y: 400, width: 400, height: 20 },
        { x: 100, y: 250, width: 100, height: 20 },
        { x: 600, y: 250, width: 100, height: 20 },
    ],
    buttons: [
        { id: 'btn1', x: 140, y: 240, width: 20, height: 10, pressed: false, color: '#ff00ff' },
        { id: 'btn2', x: 640, y: 240, width: 20, height: 10, pressed: false, color: '#ff00ff' }
    ],
    doors: [
        { id: 'door1', x: 350, y: 300, width: 100, height: 20, open: false, triggerIds: ['btn1'], reqAll: false },
        { id: 'door2', x: 350, y: 150, width: 100, height: 20, open: false, triggerIds: ['btn2'], reqAll: false }
    ],
    goal: { x: 375, y: 50, width: 50, height: 50 }
};
