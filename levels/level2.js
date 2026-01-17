module.exports = {
    id: 2,
    name: "Sacrifice",
    spawn: { x: 50, y: 500 },
    platforms: [
        { x: 0, y: 550, width: 300, height: 50 }, // Start Ground
        { x: 500, y: 550, width: 300, height: 50 }, // End Ground
        { x: 0, y: 0, width: 50, height: 600 },   // Left Wall
        { x: 750, y: 0, width: 50, height: 600 }, // Right Wall
        { x: 350, y: 300, width: 100, height: 20 }, // Top Platform for switch
    ],
    buttons: [
        { id: 'btn1', x: 390, y: 290, width: 20, height: 10, pressed: false, color: '#00ff00' } // Switch on top
    ],
    doors: [
        { id: 'bridge1', x: 300, y: 550, width: 200, height: 20, open: true, triggerIds: ['btn1'], reqAll: true, invert: true }
        // "Door" acts as a bridge. When open=false (default), it's solid? 
        // Actually, let's make it a "Door" that is a bridge. 
        // If open, it's passable (invisible?). If closed, it's solid.
        // Wait, standard door logic: Closed = Solid. Open = Passable.
        // We want a bridge that appears when button is pressed.
        // So default: Open (Passable/Invisible - fall through). Pressed: Closed (Solid - walk on).
        // Let's invert the logic in the server or just swap the visual.
        // Let's say: Door is normally solid (Closed). We want it to be solid ONLY when pressed.
        // So default is Open (Passable). Pressed -> Closed (Solid).
        // I'll handle "invert" property in server.
    ],
    goal: { x: 700, y: 500, width: 50, height: 50 }
};
