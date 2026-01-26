// Level Editor for Multiplayer Co-op Platformer
// Provides visual editing of levels with export/import JSON support

const canvas = document.getElementById('editor-canvas');
const ctx = canvas.getContext('2d');

// Constants matching the game
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
const GRID_SIZE = 32;
const MIN_OBJECT_SIZE = 16;

// Color constants
const COLORS = {
    platform: '#888888',
    'button-red': '#ff4444',
    'button-green': '#44ff44',
    'button-yellow': '#ffff44',
    door: '#aaaaaa',
    spawn: '#44aaff',
    goal: 'rgba(255, 255, 0, 0.5)',
    grid: 'rgba(255, 255, 255, 0.1)',
    selection: '#667eea',
    selectionFill: 'rgba(102, 126, 234, 0.2)'
};

// Level data structure
let levelData = {
    id: 0,
    name: 'My Custom Level',
    spawn: { x: 50, y: 500 },
    platforms: [
        { x: 0, y: 550, width: 800, height: 50 } // Default ground
    ],
    buttons: [],
    doors: [],
    goal: { x: 700, y: 500, width: 50, height: 50 },
    timer: -1
};

// Editor state
let currentTool = 'select';
let selectedObject = null;
let selectedType = null;
let isDrawing = false;
let isDragging = false;
let isResizing = false;
let resizeHandle = null;
let drawStart = { x: 0, y: 0 };
let dragOffset = { x: 0, y: 0 };
let showGrid = true;
let buttonIdCounter = 1;
let doorIdCounter = 1;

// UI Elements
const levelNameInput = document.getElementById('level-name');
const gridToggle = document.getElementById('grid-toggle');
const propertiesPanel = document.getElementById('properties-panel');
const noSelection = document.getElementById('no-selection');
const toast = document.getElementById('toast');

// Property inputs
const propType = document.getElementById('prop-type');
const propX = document.getElementById('prop-x');
const propY = document.getElementById('prop-y');
const propWidth = document.getElementById('prop-width');
const propHeight = document.getElementById('prop-height');
const propId = document.getElementById('prop-id');
const propDoorId = document.getElementById('prop-door-id');
const propTriggers = document.getElementById('prop-triggers');
const propReqAll = document.getElementById('prop-reqall');
const propInvert = document.getElementById('prop-invert');
const propTimer = document.getElementById('prop-timer');

// Initialize the editor
function init() {
    setupToolbar();
    setupPalette();
    setupProperties();
    setupCanvasEvents();
    setupKeyboard();
    render();
}

// Setup toolbar buttons
function setupToolbar() {
    document.getElementById('btn-new').addEventListener('click', newLevel);
    document.getElementById('btn-save').addEventListener('click', saveLevel);
    document.getElementById('btn-load').addEventListener('click', () => {
        document.getElementById('modal-import').classList.add('visible');
    });
    document.getElementById('btn-test').addEventListener('click', testLevel);

    document.getElementById('file-input').addEventListener('change', handleFileUpload);

    // Import modal
    document.getElementById('btn-import-cancel').addEventListener('click', () => {
        document.getElementById('modal-import').classList.remove('visible');
    });
    document.getElementById('btn-import-confirm').addEventListener('click', importFromModal);

    levelNameInput.addEventListener('change', () => {
        levelData.name = levelNameInput.value || 'Unnamed Level';
    });

    gridToggle.addEventListener('change', () => {
        showGrid = gridToggle.checked;
        render();
    });
}

// Setup object palette
function setupPalette() {
    const paletteButtons = document.querySelectorAll('.palette-btn');
    paletteButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            paletteButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentTool = btn.dataset.tool;
            if (currentTool !== 'select') {
                deselectObject();
            }
        });
    });
}

// Setup property panel
function setupProperties() {
    const updateFromProps = () => {
        if (!selectedObject) return;

        selectedObject.x = parseInt(propX.value) || 0;
        selectedObject.y = parseInt(propY.value) || 0;

        if (selectedType !== 'spawn') {
            selectedObject.width = Math.max(MIN_OBJECT_SIZE, parseInt(propWidth.value) || MIN_OBJECT_SIZE);
            selectedObject.height = Math.max(MIN_OBJECT_SIZE, parseInt(propHeight.value) || MIN_OBJECT_SIZE);
        }

        if (selectedType === 'button') {
            selectedObject.id = propId.value || 'btn' + buttonIdCounter;
        }

        if (selectedType === 'door') {
            selectedObject.id = propDoorId.value || 'door' + doorIdCounter;
            selectedObject.triggerIds = propTriggers.value.split(',').map(s => s.trim()).filter(s => s);
            selectedObject.reqAll = propReqAll.checked;
            selectedObject.invert = propInvert.checked;
        }

        render();
    };

    [propX, propY, propWidth, propHeight, propId, propDoorId, propTriggers].forEach(input => {
        input.addEventListener('change', updateFromProps);
    });

    [propReqAll, propInvert].forEach(checkbox => {
        checkbox.addEventListener('change', updateFromProps);
    });

    document.getElementById('btn-delete').addEventListener('click', deleteSelected);
}

// Setup canvas mouse events
function setupCanvasEvents() {
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('mouseleave', onMouseUp);
}

// Setup keyboard shortcuts
function setupKeyboard() {
    document.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        if (e.key === 'Delete' || e.key === 'Backspace') {
            deleteSelected();
        }
        if (e.key === 'Escape') {
            deselectObject();
        }
    });
}

// Mouse position helpers
function getMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
    };
}

function snapToGrid(value) {
    if (!showGrid) return value;
    return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

// Mouse event handlers
function onMouseDown(e) {
    const pos = getMousePos(e);

    if (currentTool === 'select') {
        // Check for resize handles first
        if (selectedObject && selectedType !== 'spawn') {
            const handle = getResizeHandle(pos);
            if (handle) {
                isResizing = true;
                resizeHandle = handle;
                return;
            }
        }

        // Check for object selection
        const hit = hitTest(pos);
        if (hit) {
            selectObject(hit.obj, hit.type);
            isDragging = true;
            dragOffset = {
                x: pos.x - hit.obj.x,
                y: pos.y - hit.obj.y
            };
        } else {
            deselectObject();
        }
    } else {
        // Drawing new object
        isDrawing = true;
        drawStart = { x: snapToGrid(pos.x), y: snapToGrid(pos.y) };
    }
}

function onMouseMove(e) {
    const pos = getMousePos(e);

    if (isDrawing) {
        // Preview drawing
        render();
        const x = Math.min(drawStart.x, snapToGrid(pos.x));
        const y = Math.min(drawStart.y, snapToGrid(pos.y));
        const w = Math.abs(snapToGrid(pos.x) - drawStart.x) || GRID_SIZE;
        const h = Math.abs(snapToGrid(pos.y) - drawStart.y) || GRID_SIZE;

        ctx.strokeStyle = COLORS.selection;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(x, y, w, h);
        ctx.setLineDash([]);
    }

    if (isDragging && selectedObject) {
        selectedObject.x = snapToGrid(pos.x - dragOffset.x);
        selectedObject.y = snapToGrid(pos.y - dragOffset.y);
        updatePropertiesPanel();
        render();
    }

    if (isResizing && selectedObject) {
        resizeObject(pos);
        updatePropertiesPanel();
        render();
    }

    // Update cursor
    if (currentTool === 'select' && selectedObject && selectedType !== 'spawn') {
        const handle = getResizeHandle(pos);
        if (handle) {
            canvas.style.cursor = handle + '-resize';
        } else {
            canvas.style.cursor = 'move';
        }
    } else if (currentTool === 'select') {
        const hit = hitTest(pos);
        canvas.style.cursor = hit ? 'move' : 'default';
    } else {
        canvas.style.cursor = 'crosshair';
    }
}

function onMouseUp(e) {
    const pos = getMousePos(e);

    if (isDrawing) {
        const x = Math.min(drawStart.x, snapToGrid(pos.x));
        const y = Math.min(drawStart.y, snapToGrid(pos.y));
        const w = Math.max(MIN_OBJECT_SIZE, Math.abs(snapToGrid(pos.x) - drawStart.x) || GRID_SIZE);
        const h = Math.max(MIN_OBJECT_SIZE, Math.abs(snapToGrid(pos.y) - drawStart.y) || GRID_SIZE);

        createObject(currentTool, x, y, w, h);
    }

    isDrawing = false;
    isDragging = false;
    isResizing = false;
    resizeHandle = null;
    render();
}

// Create new object
function createObject(tool, x, y, w, h) {
    let obj;
    let type;

    switch (tool) {
        case 'platform':
            obj = { x, y, width: w, height: h };
            levelData.platforms.push(obj);
            type = 'platform';
            break;

        case 'button-red':
        case 'button-green':
        case 'button-yellow':
            const color = COLORS[tool];
            obj = {
                id: 'btn' + buttonIdCounter++,
                x, y,
                width: Math.max(20, w),
                height: Math.max(10, h / 4),
                pressed: false,
                color
            };
            levelData.buttons.push(obj);
            type = 'button';
            break;

        case 'door':
            obj = {
                id: 'door' + doorIdCounter++,
                x, y,
                width: Math.max(20, w / 4),
                height: h,
                open: false,
                triggerIds: [],
                reqAll: false,
                invert: false
            };
            levelData.doors.push(obj);
            type = 'door';
            break;

        case 'spawn':
            levelData.spawn = { x, y };
            obj = levelData.spawn;
            type = 'spawn';
            break;

        case 'goal':
            levelData.goal = { x, y, width: w, height: h };
            obj = levelData.goal;
            type = 'goal';
            break;
    }

    if (obj) {
        selectObject(obj, type);
        showToast('Object created!', 'success');
    }
}

// Hit testing
function hitTest(pos) {
    // Check in reverse order (top-most first)

    // Goal
    if (levelData.goal && isPointInRect(pos, levelData.goal)) {
        return { obj: levelData.goal, type: 'goal' };
    }

    // Spawn (check as a 32x32 area)
    const spawnRect = { x: levelData.spawn.x, y: levelData.spawn.y, width: 32, height: 32 };
    if (isPointInRect(pos, spawnRect)) {
        return { obj: levelData.spawn, type: 'spawn' };
    }

    // Doors
    for (let i = levelData.doors.length - 1; i >= 0; i--) {
        if (isPointInRect(pos, levelData.doors[i])) {
            return { obj: levelData.doors[i], type: 'door' };
        }
    }

    // Buttons
    for (let i = levelData.buttons.length - 1; i >= 0; i--) {
        if (isPointInRect(pos, levelData.buttons[i])) {
            return { obj: levelData.buttons[i], type: 'button' };
        }
    }

    // Platforms
    for (let i = levelData.platforms.length - 1; i >= 0; i--) {
        if (isPointInRect(pos, levelData.platforms[i])) {
            return { obj: levelData.platforms[i], type: 'platform' };
        }
    }

    return null;
}

function isPointInRect(point, rect) {
    const w = rect.width || 32;
    const h = rect.height || 32;
    return point.x >= rect.x && point.x <= rect.x + w &&
        point.y >= rect.y && point.y <= rect.y + h;
}

// Resize handles
function getResizeHandle(pos) {
    if (!selectedObject || selectedType === 'spawn') return null;

    const obj = selectedObject;
    const w = obj.width || 32;
    const h = obj.height || 32;
    const handleSize = 8;

    // Check corners
    if (pos.x >= obj.x + w - handleSize && pos.x <= obj.x + w + handleSize &&
        pos.y >= obj.y + h - handleSize && pos.y <= obj.y + h + handleSize) {
        return 'se';
    }
    if (pos.x >= obj.x - handleSize && pos.x <= obj.x + handleSize &&
        pos.y >= obj.y + h - handleSize && pos.y <= obj.y + h + handleSize) {
        return 'sw';
    }
    if (pos.x >= obj.x + w - handleSize && pos.x <= obj.x + w + handleSize &&
        pos.y >= obj.y - handleSize && pos.y <= obj.y + handleSize) {
        return 'ne';
    }
    if (pos.x >= obj.x - handleSize && pos.x <= obj.x + handleSize &&
        pos.y >= obj.y - handleSize && pos.y <= obj.y + handleSize) {
        return 'nw';
    }

    return null;
}

function resizeObject(pos) {
    if (!selectedObject || !resizeHandle) return;

    const snappedX = snapToGrid(pos.x);
    const snappedY = snapToGrid(pos.y);

    switch (resizeHandle) {
        case 'se':
            selectedObject.width = Math.max(MIN_OBJECT_SIZE, snappedX - selectedObject.x);
            selectedObject.height = Math.max(MIN_OBJECT_SIZE, snappedY - selectedObject.y);
            break;
        case 'sw':
            const newWidthSW = selectedObject.x + selectedObject.width - snappedX;
            if (newWidthSW >= MIN_OBJECT_SIZE) {
                selectedObject.x = snappedX;
                selectedObject.width = newWidthSW;
            }
            selectedObject.height = Math.max(MIN_OBJECT_SIZE, snappedY - selectedObject.y);
            break;
        case 'ne':
            selectedObject.width = Math.max(MIN_OBJECT_SIZE, snappedX - selectedObject.x);
            const newHeightNE = selectedObject.y + selectedObject.height - snappedY;
            if (newHeightNE >= MIN_OBJECT_SIZE) {
                selectedObject.y = snappedY;
                selectedObject.height = newHeightNE;
            }
            break;
        case 'nw':
            const newWidthNW = selectedObject.x + selectedObject.width - snappedX;
            const newHeightNW = selectedObject.y + selectedObject.height - snappedY;
            if (newWidthNW >= MIN_OBJECT_SIZE) {
                selectedObject.x = snappedX;
                selectedObject.width = newWidthNW;
            }
            if (newHeightNW >= MIN_OBJECT_SIZE) {
                selectedObject.y = snappedY;
                selectedObject.height = newHeightNW;
            }
            break;
    }
}

// Selection management
function selectObject(obj, type) {
    selectedObject = obj;
    selectedType = type;
    updatePropertiesPanel();
    render();
}

function deselectObject() {
    selectedObject = null;
    selectedType = null;
    propertiesPanel.classList.remove('visible');
    noSelection.style.display = 'block';
    render();
}

function updatePropertiesPanel() {
    if (!selectedObject) return;

    noSelection.style.display = 'none';
    propertiesPanel.classList.add('visible');

    // Type name
    const typeNames = {
        platform: 'Platform',
        button: 'Button',
        door: 'Door',
        spawn: 'Spawn Point',
        goal: 'Goal Zone'
    };
    propType.value = typeNames[selectedType] || selectedType;

    // Position
    propX.value = selectedObject.x;
    propY.value = selectedObject.y;

    // Size (not for spawn)
    if (selectedType === 'spawn') {
        propWidth.value = 32;
        propHeight.value = 32;
        propWidth.disabled = true;
        propHeight.disabled = true;
    } else {
        propWidth.value = selectedObject.width || 32;
        propHeight.value = selectedObject.height || 32;
        propWidth.disabled = false;
        propHeight.disabled = false;
    }

    // Button-specific
    document.getElementById('prop-id-group').style.display = selectedType === 'button' ? 'block' : 'none';
    if (selectedType === 'button') {
        propId.value = selectedObject.id || '';
    }

    // Door-specific
    const isDoor = selectedType === 'door';
    document.getElementById('prop-door-id-group').style.display = isDoor ? 'block' : 'none';
    document.getElementById('prop-triggers-group').style.display = isDoor ? 'block' : 'none';
    document.getElementById('prop-reqall-group').style.display = isDoor ? 'block' : 'none';
    document.getElementById('prop-invert-group').style.display = isDoor ? 'block' : 'none';

    if (isDoor) {
        propDoorId.value = selectedObject.id || '';
        propTriggers.value = (selectedObject.triggerIds || []).join(', ');
        propReqAll.checked = selectedObject.reqAll || false;
        propInvert.checked = selectedObject.invert || false;
    }
}

function deleteSelected() {
    if (!selectedObject) return;

    switch (selectedType) {
        case 'platform':
            levelData.platforms = levelData.platforms.filter(p => p !== selectedObject);
            break;
        case 'button':
            levelData.buttons = levelData.buttons.filter(b => b !== selectedObject);
            break;
        case 'door':
            levelData.doors = levelData.doors.filter(d => d !== selectedObject);
            break;
        case 'spawn':
            showToast('Cannot delete spawn point!', 'error');
            return;
        case 'goal':
            showToast('Cannot delete goal zone!', 'error');
            return;
    }

    showToast('Object deleted!', 'success');
    deselectObject();
}

// Rendering
function render() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Background
    ctx.fillStyle = '#333';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Grid
    if (showGrid) {
        ctx.strokeStyle = COLORS.grid;
        ctx.lineWidth = 1;
        for (let x = 0; x <= CANVAS_WIDTH; x += GRID_SIZE) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, CANVAS_HEIGHT);
            ctx.stroke();
        }
        for (let y = 0; y <= CANVAS_HEIGHT; y += GRID_SIZE) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(CANVAS_WIDTH, y);
            ctx.stroke();
        }
    }

    // Platforms
    ctx.fillStyle = COLORS.platform;
    for (const p of levelData.platforms) {
        ctx.fillRect(p.x, p.y, p.width, p.height);
    }

    // Buttons
    for (const btn of levelData.buttons) {
        ctx.fillStyle = btn.color;
        ctx.fillRect(btn.x, btn.y, btn.width, btn.height);
        // Label
        ctx.fillStyle = '#000';
        ctx.font = '10px Inter, sans-serif';
        ctx.fillText(btn.id, btn.x + 2, btn.y + btn.height - 2);
    }

    // Doors
    for (const door of levelData.doors) {
        ctx.fillStyle = COLORS.door;
        ctx.fillRect(door.x, door.y, door.width, door.height);
        // Label
        ctx.fillStyle = '#000';
        ctx.font = '10px Inter, sans-serif';
        ctx.save();
        ctx.translate(door.x + door.width / 2, door.y + door.height / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(door.id, -15, 4);
        ctx.restore();
    }

    // Goal
    if (levelData.goal) {
        ctx.fillStyle = COLORS.goal;
        ctx.fillRect(levelData.goal.x, levelData.goal.y, levelData.goal.width, levelData.goal.height);
        ctx.strokeStyle = '#ffff00';
        ctx.lineWidth = 2;
        ctx.strokeRect(levelData.goal.x, levelData.goal.y, levelData.goal.width, levelData.goal.height);
        ctx.fillStyle = '#000';
        ctx.font = '12px Inter, sans-serif';
        ctx.fillText('GOAL', levelData.goal.x + 5, levelData.goal.y + levelData.goal.height / 2 + 4);
    }

    // Spawn Point
    ctx.fillStyle = COLORS.spawn;
    ctx.beginPath();
    ctx.arc(levelData.spawn.x + 16, levelData.spawn.y + 16, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText('SPAWN', levelData.spawn.x, levelData.spawn.y - 5);

    // Selection highlight
    if (selectedObject) {
        const w = selectedObject.width || 32;
        const h = selectedObject.height || 32;

        ctx.strokeStyle = COLORS.selection;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(selectedObject.x - 2, selectedObject.y - 2, w + 4, h + 4);
        ctx.setLineDash([]);

        // Resize handles (not for spawn)
        if (selectedType !== 'spawn') {
            const handleSize = 8;
            ctx.fillStyle = COLORS.selection;
            // Corners
            ctx.fillRect(selectedObject.x - handleSize / 2, selectedObject.y - handleSize / 2, handleSize, handleSize);
            ctx.fillRect(selectedObject.x + w - handleSize / 2, selectedObject.y - handleSize / 2, handleSize, handleSize);
            ctx.fillRect(selectedObject.x - handleSize / 2, selectedObject.y + h - handleSize / 2, handleSize, handleSize);
            ctx.fillRect(selectedObject.x + w - handleSize / 2, selectedObject.y + h - handleSize / 2, handleSize, handleSize);
        }
    }
}

// Level operations
function newLevel() {
    if (!confirm('Create a new level? All unsaved changes will be lost.')) return;

    levelData = {
        id: 0,
        name: 'My Custom Level',
        spawn: { x: 50, y: 500 },
        platforms: [
            { x: 0, y: 550, width: 800, height: 50 }
        ],
        buttons: [],
        doors: [],
        goal: { x: 700, y: 500, width: 50, height: 50 },
        timer: -1
    };

    levelNameInput.value = levelData.name;
    buttonIdCounter = 1;
    doorIdCounter = 1;
    deselectObject();
    showToast('New level created!', 'success');
}

function validateLevel() {
    const errors = [];

    if (!levelData.spawn) errors.push('Missing spawn point');
    if (!levelData.goal) errors.push('Missing goal zone');
    if (levelData.platforms.length === 0) errors.push('Need at least one platform');

    return errors;
}

function saveLevel() {
    levelData.name = levelNameInput.value || 'Unnamed Level';

    const errors = validateLevel();
    if (errors.length > 0) {
        showToast('Errors: ' + errors.join(', '), 'error');
        return;
    }

    // Prepare clean JSON
    const exportData = {
        id: levelData.id,
        name: levelData.name,
        spawn: { ...levelData.spawn },
        platforms: levelData.platforms.map(p => ({ x: p.x, y: p.y, width: p.width, height: p.height })),
        buttons: levelData.buttons.map(b => ({
            id: b.id,
            x: b.x, y: b.y,
            width: b.width, height: b.height,
            pressed: false,
            color: b.color
        })),
        doors: levelData.doors.map(d => ({
            id: d.id,
            x: d.x, y: d.y,
            width: d.width, height: d.height,
            open: false,
            triggerIds: d.triggerIds || [],
            reqAll: d.reqAll || false,
            invert: d.invert || false
        })),
        goal: { ...levelData.goal },
        timer: levelData.timer || -1
    };

    const json = JSON.stringify(exportData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = (levelData.name.replace(/[^a-z0-9]/gi, '_') || 'level') + '.json';
    a.click();

    URL.revokeObjectURL(url);
    showToast('Level saved!', 'success');
}

function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            loadLevelFromJSON(event.target.result);
            showToast('Level loaded!', 'success');
        } catch (err) {
            showToast('Invalid level file!', 'error');
        }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset for re-upload
}

function importFromModal() {
    const json = document.getElementById('import-textarea').value;
    try {
        loadLevelFromJSON(json);
        document.getElementById('modal-import').classList.remove('visible');
        document.getElementById('import-textarea').value = '';
        showToast('Level imported!', 'success');
    } catch (err) {
        showToast('Invalid JSON: ' + err.message, 'error');
    }
}

function loadLevelFromJSON(json) {
    const data = JSON.parse(json);

    // Validate structure
    if (!data.spawn || !data.goal || !Array.isArray(data.platforms)) {
        throw new Error('Missing required level data');
    }

    levelData = {
        id: data.id || 0,
        name: data.name || 'Imported Level',
        spawn: { x: data.spawn.x, y: data.spawn.y },
        platforms: data.platforms || [],
        buttons: data.buttons || [],
        doors: data.doors || [],
        goal: data.goal,
        timer: data.timer || -1
    };

    levelNameInput.value = levelData.name;

    // Update counters
    buttonIdCounter = levelData.buttons.length + 1;
    doorIdCounter = levelData.doors.length + 1;

    deselectObject();
}

function testLevel() {
    const errors = validateLevel();
    if (errors.length > 0) {
        showToast('Fix errors first: ' + errors.join(', '), 'error');
        return;
    }

    // Save level temporarily in localStorage
    levelData.name = levelNameInput.value || 'Test Level';
    localStorage.setItem('customLevel', JSON.stringify(levelData));

    // Navigate to game with test flag
    window.location.href = '/?testLevel=true';
}

function hostGame() {
    const errors = validateLevel();
    if (errors.length > 0) {
        showToast('Fix errors first: ' + errors.join(', '), 'error');
        return;
    }

    // Save level in localStorage for the game page to pick up
    levelData.name = levelNameInput.value || 'Custom Level';
    localStorage.setItem('customLevel', JSON.stringify(levelData));

    // Navigate to game with host flag and cache buster
    window.location.href = '/?hostLevel=true&t=' + Date.now();
}

// Toast notifications
function showToast(message, type = 'success') {
    toast.textContent = message;
    toast.className = 'toast ' + type + ' show';

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// Wire up host button
const hostBtn = document.getElementById('btn-host');
if (hostBtn) {
    hostBtn.addEventListener('click', hostGame);
}

// Start
init();

