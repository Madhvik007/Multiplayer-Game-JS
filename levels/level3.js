module.exports = {
    id: 3,
    name: "Stack",
    spawn: { x: 50, y: 500 },
    platforms: [
        { x: 0, y: 550, width: 800, height: 50 }, // Ground
        { x: 0, y: 0, width: 50, height: 600 },   // Left Wall
        { x: 750, y: 0, width: 50, height: 600 }, // Right Wall
        { x: 600, y: 200, width: 150, height: 20 }, // High Goal Platform
    ],
    buttons: [],
    doors: [],
    goal: { x: 650, y: 150, width: 50, height: 50 }
};
