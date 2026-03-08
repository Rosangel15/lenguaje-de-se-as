// script.js - VERSIÓN CORREGIDA
let scene, camera, renderer;
let currentLetterMesh = null;
let currentTextColor = new THREE.Color(1, 1, 1);

// Variables de Estabilización para la letra detectada
let lastDetectedLetter = "";
let stableFrames = 0;
const FRAMES_TO_CONFIRM = 8; // Cuadros consecutivos para confirmar una letra
let currentStableLetter = ""; // La última letra que se ha estabilizado completamente

// Variables para la formación de palabras
let confirmedLetters = []; // Array para guardar las letras confirmadas
let lastConfirmedLetter = ""; // Para evitar confirmar la misma letra múltiples veces
let isConfirmHandOpen = false; // Estado de la mano de confirmación (5 dedos)
let lastConfirmHandState = false; // Estado anterior para detectar el flanco de subida
const CONFIRM_HAND_CONFIDENCE = 6; // Cuadros necesarios para confirmar que la mano está abierta
let confirmHandStableFrames = 0;

// Variables para depuración
let debugInfo = "";

// Configuración del canvas de depuración
const canvasCtx = document.getElementById('debug_canvas').getContext('2d');

// Elementos de la UI
const wordDisplay = document.getElementById('word-display');
const currentLetterDiv = document.getElementById('current-letter');
const currentLetterBox = document.getElementById('current-letter-box');
const statusSpan = document.getElementById('gesture-status');
const deleteBtn = document.getElementById('delete-btn');

// Elementos del panel de instrucciones
const instructionsBtn = document.getElementById('instructions-btn');
const instructionsPanel = document.getElementById('instructions-panel');
const closeInstructionsBtn = document.getElementById('close-instructions');
const instructionsGrid = document.querySelector('.instructions-grid');

// Base de datos de instrucciones para cada letra
const letterInstructions = {
    'A': 'Puño cerrado, pulgar al lado del índice',
    'B': 'Mano abierta con dedos juntos, pulgar cruzado sobre la palma',
    'C': 'Dedos curvados formando una C, pulgar separado',
    'D': 'Índice arriba, pulgar tocando el dedo medio',
    'E': 'Puño cerrado, pulgar sobre los dedos',
    'F': 'Pulgar e índice tocándose, otros dedos arriba',
    'G': 'Índice y pulgar paralelos hacia un lado',
    'H': 'Índice y medio extendidos y juntos, pulgar tocando el medio',
    'I': 'Solo el meñique arriba, los demás cerrados',
    'J': 'Similar a I pero con movimiento de gancho',
    'K': 'Índice y medio arriba en V, pulgar entre ellos',
    'L': 'Índice arriba, pulgar abierto en L',
    'M': 'Dedos índice, medio y anular sobre el pulgar',
    'N': 'Similar a M pero con dos dedos sobre el pulgar',
    'O': 'Dedos tocando el pulgar formando un círculo',
    'P': 'Índice hacia abajo, pulgar tocando el medio',
    'Q': 'Índice hacia abajo, pulgar separado',
    'R': 'Índice y medio cruzados',
    'S': 'Puño cerrado, pulgar cruzado sobre los dedos',
    'T': 'Puño cerrado, pulgar entre índice y medio',
    'U': 'Índice y medio arriba y juntos',
    'V': 'Índice y medio arriba en V',
    'W': 'Índice, medio y anular arriba',
    'X': 'Índice curvado, los demás cerrados',
    'Y': 'Pulgar y meñique arriba, los demás cerrados'
};

// Inicializar el panel de instrucciones
function initInstructionsPanel() {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    
    letters.forEach(letter => {
        const instruction = letterInstructions[letter] || 'Posición no disponible';
        
        const item = document.createElement('div');
        item.className = 'instruction-item';
        item.innerHTML = `
            <div class="instruction-letter">${letter}</div>
            <div class="instruction-desc">${instruction}</div>
        `;
        
        instructionsGrid.appendChild(item);
    });
}

// Eventos del panel de instrucciones
instructionsBtn.addEventListener('click', () => {
    instructionsPanel.classList.add('visible');
});

closeInstructionsBtn.addEventListener('click', () => {
    instructionsPanel.classList.remove('visible');
});

// Cerrar panel al hacer clic fuera
document.addEventListener('click', (e) => {
    if (!instructionsPanel.contains(e.target) && 
        !instructionsBtn.contains(e.target) && 
        instructionsPanel.classList.contains('visible')) {
        instructionsPanel.classList.remove('visible');
    }
});

// Inicializar Three.js solo para la letra 3D
function initThree() {
    scene = new THREE.Scene();
    scene.background = null; // Transparente
    
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.z = 5;

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setClearColor(0x000000, 0); // Totalmente transparente
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.top = '0';
    renderer.domElement.style.left = '0';
    renderer.domElement.style.zIndex = '5';
    renderer.domElement.style.pointerEvents = 'none';
    document.body.appendChild(renderer.domElement);
}

// Crear texto 3D
function create3DText(letter) {
    // Si ya existe un mesh, lo removemos
    if (currentLetterMesh) {
        scene.remove(currentLetterMesh);
        currentLetterMesh.geometry.dispose();
        currentLetterMesh.material.dispose();
    }

    // Crear canvas para la textura
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    
    // Limpiar canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Dibujar letra
    ctx.font = 'bold 400px "Inter", "Arial", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // Gradiente neón
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, 0);
    const hue = Math.random();
    gradient.addColorStop(0, `hsl(${hue * 360}, 100%, 70%)`);
    gradient.addColorStop(0.5, `hsl(${(hue + 0.2) * 360}, 100%, 60%)`);
    gradient.addColorStop(1, `hsl(${(hue + 0.4) * 360}, 100%, 70%)`);
    
    ctx.fillStyle = gradient;
    ctx.shadowColor = 'cyan';
    ctx.shadowBlur = 30;
    ctx.fillText(letter, 256, 256);
    
    // Crear textura y material
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ 
        map: texture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false
    });
    
    // Crear sprite
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(3, 3, 1);
    sprite.position.set(0, 0, 0);
    
    currentLetterMesh = sprite;
    scene.add(sprite);
    
    // Mostrar el cuadro de letra actual
    currentLetterDiv.textContent = letter;
    currentLetterBox.classList.add('visible');
}

// Función para actualizar la palabra mostrada
function updateWordDisplay(animate = true) {
    wordDisplay.textContent = confirmedLetters.join('');
    if (animate) {
        wordDisplay.classList.add('word-update');
        setTimeout(() => wordDisplay.classList.remove('word-update'), 300);
    }
}

// --- HERRAMIENTAS MATEMÁTICAS ---

// Distancia Euclidiana 3D
function getDist3D(p1, p2) {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2) + Math.pow(p1.z - p2.z, 2));
}

// Comprueba si un dedo está completamente estirado
function isFingerUp(landmarks, tipIndex) {
    return landmarks[tipIndex].y < landmarks[tipIndex - 2].y;
}

// Comprueba si un dedo está plegado
function isFingerFolded(landmarks, tipIndex) {
    return landmarks[tipIndex].y > landmarks[tipIndex - 3].y;
}

// Comprobar si una mano tiene los 5 dedos extendidos (mano abierta)
function isHandFullyOpen(landmarks) {
    // Verificar pulgar (comparando con la base del pulgar)
    const thumbUp = landmarks[4].y < landmarks[2].y;
    
    // Verificar otros dedos (la punta debe estar más arriba que la articulación media)
    const indexUp = landmarks[8].y < landmarks[6].y;
    const middleUp = landmarks[12].y < landmarks[10].y;
    const ringUp = landmarks[16].y < landmarks[14].y;
    const pinkyUp = landmarks[20].y < landmarks[18].y;
    
    // También verificar que los dedos no estén demasiado doblados
    const indexStraight = landmarks[8].y < landmarks[5].y;
    const middleStraight = landmarks[12].y < landmarks[9].y;
    const ringStraight = landmarks[16].y < landmarks[13].y;
    const pinkyStraight = landmarks[20].y < landmarks[17].y;
    
    return thumbUp && indexUp && middleUp && ringUp && pinkyUp && 
           indexStraight && middleStraight && ringStraight && pinkyStraight;
}

// Lógica Principal de Detección de Señas
function detectLetterMath(landmarks, label) {
    const isRight = label === "Right";
    
    // Distancias clave
    const thumbToIndex = getDist3D(landmarks[4], landmarks[8]);
    const thumbToMiddle = getDist3D(landmarks[4], landmarks[12]);
    const indexToMiddle = getDist3D(landmarks[8], landmarks[12]);
    const thumbToPinkyBase = getDist3D(landmarks[4], landmarks[17]);
    const thumbToRingBase = getDist3D(landmarks[4], landmarks[13]);
    const indexToPalm = getDist3D(landmarks[8], landmarks[0]);
    
    // Estados básicos de los dedos
    const iUp = isFingerUp(landmarks, 8);
    const mUp = isFingerUp(landmarks, 12);
    const rUp = isFingerUp(landmarks, 16);
    const pUp = isFingerUp(landmarks, 20);
    
    const iFolded = isFingerFolded(landmarks, 8);
    const mFolded = isFingerFolded(landmarks, 12);
    const rFolded = isFingerFolded(landmarks, 16);
    const pFolded = isFingerFolded(landmarks, 20);

    // El pulgar
    const tOpen = isRight ? (landmarks[4].x < landmarks[3].x) : (landmarks[4].x > landmarks[3].x);
    const tCrossed = isRight ? (landmarks[4].x > landmarks[5].x) : (landmarks[4].x < landmarks[5].x);
    const tUp = landmarks[4].y < landmarks[3].y;

    // --- HEURÍSTICAS DE DETECCIÓN ---
    
    // Letra A: Puño cerrado, pulgar al lado
    if (iFolded && mFolded && rFolded && pFolded && !tCrossed && indexToPalm < 0.15) {
        return "A";
    }
    
    // Letra B: Mano abierta con dedos juntos, pulgar cruzado
    if (iUp && mUp && rUp && pUp && tCrossed) {
        return "B";
    }
    
    // Letra C: Dedos curvados formando una C
    if (!iUp && !iFolded && thumbToIndex > 0.1 && thumbToIndex < 0.25) {
        return "C";
    }
    
    // Letra D: Índice arriba, pulgar tocando el medio
    if (iUp && !mUp && !rUp && !pUp && thumbToMiddle < 0.1) {
        return "D";
    }
    
    // Letra E: Puño cerrado, pulgar sobre los dedos
    if (iFolded && mFolded && rFolded && pFolded && tCrossed) {
        return "E";
    }
    
    // Letra F: Pulgar e índice tocándose, otros dedos arriba
    if (thumbToIndex < 0.05 && mUp && rUp && pUp) {
        return "F";
    }
    
    // Letra G: Índice y pulgar paralelos hacia un lado (simplificado)
    if (iUp && !mUp && !rUp && !pUp && tOpen) {
        return "G";
    }
    
    // Letra H: Índice y medio extendidos y juntos
    if (iUp && mUp && !rUp && !pUp && indexToMiddle < 0.04) {
        return "H";
    }
    
    // Letra I: Solo meñique arriba
    if (pUp && !iUp && !mUp && !rUp) {
        return "I";
    }
    
    // Letra K: Índice y medio arriba en V, pulgar entre ellos
    if (iUp && mUp && !rUp && !pUp && thumbToMiddle < 0.1 && thumbToIndex < 0.1) {
        return "K";
    }
    
    // Letra L: Índice arriba, pulgar abierto
    if (iUp && tOpen && !mUp && !rUp && !pUp) {
        return "L";
    }
    
    // Letra M: Dedos sobre el pulgar
    if (iFolded && mFolded && rFolded && !pFolded && thumbToPinkyBase < 0.1) {
        return "M";
    }
    
    // Letra N: Similar a M pero con dos dedos
    if (iFolded && mFolded && !rFolded && !pFolded && thumbToMiddle < 0.1) {
        return "N";
    }
    
    // Letra O: Dedos tocando el pulgar formando círculo
    if (thumbToIndex < 0.07 && thumbToMiddle < 0.07 && !iFolded && !mFolded) {
        return "O";
    }
    
    // Letra P: Índice hacia abajo
    if (!iUp && iFolded && mUp && !rUp && !pUp) {
        return "P";
    }
    
    // Letra Q: Índice hacia abajo con pulgar separado
    if (!iUp && iFolded && !mUp && !rUp && !pUp && tOpen) {
        return "Q";
    }
    
    // Letra R: Índice y medio cruzados
    if (iUp && mUp && !rUp && !pUp && indexToMiddle < 0.06) {
        const crossed = isRight ? (landmarks[8].x > landmarks[12].x) : (landmarks[8].x < landmarks[12].x);
        if (crossed) return "R";
    }
    
    // Letra S: Puño cerrado, pulgar cruzado
    if (iFolded && mFolded && rFolded && pFolded && tCrossed) {
        return "S";
    }
    
    // Letra T: Puño cerrado, pulgar entre índice y medio
    if (iFolded && mFolded && rFolded && pFolded && thumbToIndex < 0.05) {
        return "T";
    }
    
    // Letra U: Índice y medio arriba y juntos
    if (iUp && mUp && !rUp && !pUp && indexToMiddle < 0.04) {
        return "U";
    }
    
    // Letra V: Índice y medio arriba en V
    if (iUp && mUp && !rUp && !pUp && indexToMiddle > 0.05) {
        return "V";
    }
    
    // Letra W: Índice, medio y anular arriba
    if (iUp && mUp && rUp && !pUp) {
        return "W";
    }
    
    // Letra X: Índice curvado
    if (!iUp && iFolded && !mUp && !rUp && !pUp) {
        return "X";
    }
    
    // Letra Y: Pulgar y meñique arriba
    if (tOpen && pUp && !iUp && !mUp && !rUp) {
        return "Y";
    }

    return null;
}

function onResults(results) {
    // Actualizar canvas de depuración
    const debugCanvas = document.getElementById('debug_canvas');
    debugCanvas.width = window.innerWidth;
    debugCanvas.height = window.innerHeight;
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, debugCanvas.width, debugCanvas.height);

    // Variables para almacenar las manos
    let letterHandLandmarks = null;
    let letterHandLabel = null;
    let confirmHandLandmarks = null;
    let confirmHandLabel = null;

    // Variable para depuración
    let handsDetected = 0;
    let openHandCount = 0;

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        handsDetected = results.multiHandLandmarks.length;
        
        // Dibujar la red de la mano
        for (const landmarks of results.multiHandLandmarks) {
            drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, {color: '#00FF00', lineWidth: 2});
            drawLandmarks(canvasCtx, landmarks, {color: '#FF0000', lineWidth: 1, radius: 3});
        }

        // Primero, identificar qué manos están abiertas
        const handStates = [];
        for (let i = 0; i < results.multiHandLandmarks.length; i++) {
            const landmarks = results.multiHandLandmarks[i];
            const isOpen = isHandFullyOpen(landmarks);
            handStates.push({
                landmarks: landmarks,
                label: results.multiHandedness[i].label,
                isOpen: isOpen
            });
            if (isOpen) openHandCount++;
        }

        // Lógica para asignar roles según las manos detectadas
        if (handsDetected === 2) {
            // Con dos manos, buscamos una mano abierta (confirmación) y otra cerrada (letra)
            const openHand = handStates.find(h => h.isOpen);
            const closedHand = handStates.find(h => !h.isOpen);
            
            if (openHand && closedHand) {
                // Tenemos una mano abierta y una cerrada
                confirmHandLandmarks = openHand.landmarks;
                confirmHandLabel = openHand.label;
                letterHandLandmarks = closedHand.landmarks;
                letterHandLabel = closedHand.label;
                
                debugInfo = `Confirm: ${confirmHandLabel}, Letter: ${letterHandLabel}`;
            } else if (openHand && !closedHand) {
                // Ambas manos están abiertas - usar la izquierda para confirmar si es posible
                const leftHand = handStates.find(h => h.label === "Left");
                const rightHand = handStates.find(h => h.label === "Right");
                
                if (leftHand && rightHand) {
                    // Por defecto, izquierda confirma, derecha hace letra
                    confirmHandLandmarks = leftHand.landmarks;
                    confirmHandLabel = leftHand.label;
                    letterHandLandmarks = rightHand.landmarks;
                    letterHandLabel = rightHand.label;
                    debugInfo = "Ambas abiertas - Izq confirma, Der letra";
                }
            } else if (!openHand && closedHand) {
                // Ambas manos están cerradas - usar la derecha para letra
                const rightHand = handStates.find(h => h.label === "Right");
                if (rightHand) {
                    letterHandLandmarks = rightHand.landmarks;
                    letterHandLabel = rightHand.label;
                    debugInfo = "Ambas cerradas - Solo letra (derecha)";
                }
            }
        } else if (handsDetected === 1) {
            // Solo una mano: verificar si está abierta o cerrada
            const hand = handStates[0];
            
            if (hand.isOpen) {
                // Mano abierta - la tratamos como mano de confirmación
                confirmHandLandmarks = hand.landmarks;
                confirmHandLabel = hand.label;
                debugInfo = `Una mano abierta (${hand.label}) - modo confirmación`;
            } else {
                // Mano cerrada - la tratamos como mano de letra
                letterHandLandmarks = hand.landmarks;
                letterHandLabel = hand.label;
                debugInfo = `Una mano cerrada (${hand.label}) - modo letra`;
            }
        }

        // --- PROCESAR MANO DE CONFIRMACIÓN (si existe) ---
        if (confirmHandLandmarks) {
            const isOpen = isHandFullyOpen(confirmHandLandmarks);
            
            // Estabilizar estado
            if (isOpen === lastConfirmHandState) {
                confirmHandStableFrames++;
            } else {
                confirmHandStableFrames = 0;
                lastConfirmHandState = isOpen;
            }

            // Mostrar en consola para depuración
            if (confirmHandStableFrames === CONFIRM_HAND_CONFIDENCE) {
                console.log(`Mano de confirmación (${confirmHandLabel}) ${isOpen ? 'ABIERTA' : 'CERRADA'} estable`);
            }

            // Flanco de subida (mano se abre)
            if (confirmHandStableFrames > CONFIRM_HAND_CONFIDENCE && isOpen && !isConfirmHandOpen) {
                isConfirmHandOpen = true;
                console.log(`🔥 MANO ABIERTA DETECTADA - Confirmando letra: ${currentStableLetter}`);
                
                // Confirmar letra
                if (currentStableLetter && currentStableLetter !== lastConfirmedLetter) {
                    confirmedLetters.push(currentStableLetter);
                    lastConfirmedLetter = currentStableLetter;
                    updateWordDisplay(true);
                    console.log(`✅ Letra confirmada: ${currentStableLetter}, Palabra actual: ${confirmedLetters.join('')}`);
                } else if (!currentStableLetter) {
                    console.log("❌ No hay letra estable para confirmar");
                } else if (currentStableLetter === lastConfirmedLetter) {
                    console.log("⏭️ Letra ya confirmada anteriormente");
                }
            } 
            // Mano se cierra
            else if (confirmHandStableFrames > CONFIRM_HAND_CONFIDENCE && !isOpen && isConfirmHandOpen) {
                isConfirmHandOpen = false;
                lastConfirmedLetter = ""; // Permitir confirmar la misma letra de nuevo
                console.log("👋 Mano de confirmación cerrada");
            }
        } else {
            // Resetear estado de confirmación si no hay mano de confirmación
            isConfirmHandOpen = false;
            lastConfirmHandState = false;
            confirmHandStableFrames = 0;
        }

        // --- PROCESAR MANO DE LA LETRA (si existe) ---
        if (letterHandLandmarks) {
            const letter = detectLetterMath(letterHandLandmarks, letterHandLabel);

            if (letter) {
                if (letter === lastDetectedLetter) {
                    stableFrames++;
                    if (stableFrames === FRAMES_TO_CONFIRM) {
                        // Letra estabilizada
                        if (currentStableLetter !== letter) {
                            currentStableLetter = letter;
                            create3DText(letter);
                            statusSpan.textContent = `LETRA: ${letter}`;
                            statusSpan.style.color = "#00ff00";
                            console.log(`✨ Letra detectada: ${letter}`);
                        }
                    }
                } else {
                    lastDetectedLetter = letter;
                    stableFrames = 0;
                    statusSpan.textContent = `ANALIZANDO... (${letter}?)`;
                    statusSpan.style.color = "#ffff00";
                }
            } else {
                // No se detecta letra
                lastDetectedLetter = "";
                stableFrames = 0;
                currentStableLetter = "";
                statusSpan.textContent = "ESPERANDO SEÑA";
                statusSpan.style.color = "#ffffff";
                currentLetterBox.classList.remove('visible');
            }
        }

        // Actualizar estado con información de depuración
        statusSpan.setAttribute('data-debug', debugInfo);
    } else {
        // No hay manos
        lastDetectedLetter = "";
        stableFrames = 0;
        currentStableLetter = "";
        statusSpan.textContent = "SISTEMA ONLINE";
        statusSpan.style.color = "#ffffff";
        currentLetterBox.classList.remove('visible');
        
        // Resetear estados
        isConfirmHandOpen = false;
        lastConfirmHandState = false;
        confirmHandStableFrames = 0;
        debugInfo = "Sin manos detectadas";
    }

    canvasCtx.restore();
}

// Animación loop
function animate() {
    requestAnimationFrame(animate);
    
    if (renderer && scene && camera) {
        renderer.render(scene, camera);
    }
}

// Evento para borrar letra
deleteBtn.addEventListener('click', () => {
    if (confirmedLetters.length > 0) {
        confirmedLetters.pop();
        updateWordDisplay(false);
        console.log(`🗑️ Letra borrada. Palabra actual: ${confirmedLetters.join('')}`);
    }
});

// Inicializar MediaPipe Hands
const hands = new Hands({ 
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}` 
});

hands.setOptions({ 
    maxNumHands: 2, 
    modelComplexity: 1, 
    minDetectionConfidence: 0.5, // Reducido para mejor detección
    minTrackingConfidence: 0.5 
});

hands.onResults(onResults);

// Iniciar cámara
const cameraVideo = new Camera(document.getElementById('input_video'), {
    onFrame: async () => { 
        await hands.send({ image: document.getElementById('input_video') }); 
    },
    width: 1280, 
    height: 720
});

cameraVideo.start();

// Inicializar Three.js
initThree();
animate();

// Inicializar panel de instrucciones
initInstructionsPanel();

// Manejar resize
window.addEventListener('resize', () => {
    if (camera) {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    }
    
    const debugCanvas = document.getElementById('debug_canvas');
    debugCanvas.width = window.innerWidth;
    debugCanvas.height = window.innerHeight;
});

// Añadir instrucciones de uso en consola
console.log(`
🎮 INSTRUCCIONES:
- Mano derecha: forma la letra
- Mano izquierda extendida (5 dedos): confirma y pega la letra
- Botón ⌫: borra última letra
- Panel de instrucciones: ? en la esquina superior derecha
`);