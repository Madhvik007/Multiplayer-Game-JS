module.exports = {
    id: 1,
    name: "Trust",
    spawn: { x: 50, y: 500 },
    platforms: [
        { x: 0, y: 550, width: 800, height: 50 }, // Ground
        { x: 0, y: 0, width: 50, height: 600 },   // Left Wall
        { x: 750, y: 0, width: 50, height: 600 }, // Right Wall
        { x: 300, y: 450, width: 200, height: 20 }, // Middle Platform
    ],
    buttons: [
        { id: 'btn1', x: 100, y: 540, width: 40, height: 10, pressed: false, color: '#ff0000' },
        { id: 'btn2', x: 660, y: 540, width: 40, height: 10, pressed: false, color: '#ff0000' }
    ],
    doors: [
        { id: 'door1', x: 350, y: 250, width: 20, height: 150, open: false, triggerIds: ['btn1', 'btn2'], reqAll: true } // Blocks goal area
    ],
    goal: { x: 380, y: 300, width: 50, height: 50 }
};
