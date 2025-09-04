import { useEffect, useRef, useCallback } from 'react'
import * as THREE from 'three'
// Using any types for Three.js addons as they don't have TypeScript definitions
import TWEEN from 'three/examples/jsm/libs/tween.module.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS3DRenderer, CSS3DSprite } from 'three/examples/jsm/renderers/CSS3DRenderer.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'

interface SelectedFile {
    name: string
    path: string
    size?: number
}

interface STLVisualizerProps {
    selectedFiles: SelectedFile[]
}

export default function STLVisualizer({ selectedFiles }: STLVisualizerProps) {
    const containerRef = useRef<HTMLDivElement>(null)
    const sceneRef = useRef<THREE.Scene | null>(null)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const css3dRendererRef = useRef<any>(null)
    const webglRendererRef = useRef<THREE.WebGLRenderer | null>(null)
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const controlsRef = useRef<any>(null)
    const animationIdRef = useRef<number | null>(null)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const objectsRef = useRef<any[]>([])
    const positionsRef = useRef<number[]>([])
    const currentRef = useRef<number>(0)
    const stlMeshesRef = useRef<THREE.Mesh[]>([])
    const isShowingAnimationRef = useRef<boolean>(true)

    const particlesTotal = 512

    const updateSize = useCallback(() => {
        if (!containerRef.current || !cameraRef.current) return

        const container = containerRef.current
        const camera = cameraRef.current

        const width = container.clientWidth
        const height = container.clientHeight

        // Update camera aspect ratio
        camera.aspect = width / height
        camera.updateProjectionMatrix()

        // Update renderer size
        if (css3dRendererRef.current) {
            css3dRendererRef.current.setSize(width, height)
        }
        if (webglRendererRef.current) {
            webglRendererRef.current.setSize(width, height)
        }
    }, [])

    const transition = useCallback(() => {
        const positions = positionsRef.current
        const objects = objectsRef.current
        const current = currentRef.current

        const offset = current * particlesTotal * 3
        const duration = 2000

        for (let i = 0, j = offset; i < particlesTotal; i++, j += 3) {
            const object = objects[i]
            if (!object) continue

            new TWEEN.Tween(object.position)
                .to({
                    x: positions[j],
                    y: positions[j + 1],
                    z: positions[j + 2]
                }, Math.random() * duration + duration)
                .easing(TWEEN.Easing.Exponential.InOut)
                .start()
        }

        new TWEEN.Tween({})
            .to({}, duration * 3)
            .onComplete(() => {
                transition()
            })
            .start()

        currentRef.current = (current + 1) % 4
    }, [particlesTotal])

    const fitCameraToModels = useCallback(() => {
        if (!cameraRef.current || stlMeshesRef.current.length === 0) return

        const camera = cameraRef.current
        const meshes = stlMeshesRef.current

        // Calculate bounding box of all models
        const box = new THREE.Box3()
        meshes.forEach(mesh => {
            const meshBox = new THREE.Box3().setFromObject(mesh)
            box.union(meshBox)
        })

        if (box.isEmpty()) return

        // Get the size and center of the bounding box
        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        const maxDim = Math.max(size.x, size.y, size.z)

        // Calculate camera distance to fit all models
        const fov = camera.fov * (Math.PI / 180)
        const distance = maxDim / (2 * Math.tan(fov / 2)) * 1.5 // 1.5 factor for some padding

        // Position camera to look at the center from a good angle
        camera.position.set(
            center.x + distance * 0.8,
            center.y + distance * 0.6,
            center.z + distance
        )
        camera.lookAt(center)

        // Update controls target
        if (controlsRef.current) {
            controlsRef.current.target.copy(center)
            controlsRef.current.update()
        }
    }, [])

    const loadSTLFiles = useCallback(async (files: SelectedFile[]) => {
        if (!sceneRef.current) return

        const scene = sceneRef.current
        const loader = new STLLoader()

        // Clear existing STL meshes
        stlMeshesRef.current.forEach(mesh => {
            scene.remove(mesh)
        })
        stlMeshesRef.current = []

        // Load new STL files
        const loadedMeshes = []

        for (const file of files) {
            try {
                // Read file data through IPC
                const arrayBuffer = await window.ipcRenderer.invoke('read-stl-file', file.path)

                // Parse the STL data
                const geometry = loader.parse(arrayBuffer)

                // Create material with different colors for multiple files
                const colorHue = files.length > 1 ? (files.indexOf(file) / files.length) * 360 : 120
                const color = new THREE.Color().setHSL(colorHue / 360, 0.7, 0.5)

                const material = new THREE.MeshPhongMaterial({
                    color: color,
                    shininess: 100,
                    transparent: false
                })

                // Create mesh
                const mesh = new THREE.Mesh(geometry, material)

                // Don't center individual geometries yet - we'll calculate volume-weighted center later

                scene.add(mesh)
                stlMeshesRef.current.push(mesh)
                loadedMeshes.push(mesh)

                console.log(`Successfully loaded STL file: ${file.name}`)
            } catch (error) {
                console.error(`Error loading STL file ${file.name}:`, error)
            }
        }

        // Calculate volume-weighted center (center of mass) and reposition all models
        if (loadedMeshes.length > 0) {
            let totalVolume = 0
            const volumeWeightedCenter = new THREE.Vector3(0, 0, 0)

            // Calculate volume and volume-weighted center for each mesh
            loadedMeshes.forEach(mesh => {
                mesh.geometry.computeBoundingBox()
                const box = mesh.geometry.boundingBox!
                const size = box.getSize(new THREE.Vector3())
                const center = box.getCenter(new THREE.Vector3())

                // Approximate volume using bounding box
                const volume = size.x * size.y * size.z

                if (volume > 0) {
                    volumeWeightedCenter.add(center.multiplyScalar(volume))
                    totalVolume += volume
                }
            })

            // Calculate final volume-weighted center
            if (totalVolume > 0) {
                volumeWeightedCenter.divideScalar(totalVolume)

                // Translate all meshes so volume-weighted center becomes origin
                loadedMeshes.forEach(mesh => {
                    mesh.geometry.translate(-volumeWeightedCenter.x, -volumeWeightedCenter.y, -volumeWeightedCenter.z)
                })

                console.log(`Volume-weighted center calculated and applied: (${volumeWeightedCenter.x.toFixed(2)}, ${volumeWeightedCenter.y.toFixed(2)}, ${volumeWeightedCenter.z.toFixed(2)})`)
            }

            // Apply intelligent scaling if needed (scale all models together to maintain relative positions)
            const overallBox = new THREE.Box3()
            loadedMeshes.forEach(mesh => {
                const meshBox = new THREE.Box3().setFromObject(mesh)
                overallBox.union(meshBox)
            })

            if (!overallBox.isEmpty()) {
                const size = overallBox.getSize(new THREE.Vector3())
                const maxDimension = Math.max(size.x, size.y, size.z)

                // Only scale if the models are extremely large or small
                if (maxDimension > 2000 || maxDimension < 10) {
                    const targetSize = files.length === 1 ? 200 : 500 // Larger target for assemblies
                    const scale = targetSize / maxDimension

                    // Apply same scale to all models to maintain relative positions
                    loadedMeshes.forEach(mesh => {
                        mesh.scale.setScalar(scale)
                    })

                    console.log(`Applied uniform scaling factor: ${scale} to maintain relative positions`)
                }
            }
        }

        // Fit camera to the loaded models
        if (stlMeshesRef.current.length > 0) {
            // Small delay to ensure geometry is properly processed
            setTimeout(() => {
                fitCameraToModels()
            }, 100)
        }
    }, [fitCameraToModels])

    const showAnimation = useCallback(() => {
        if (!containerRef.current || !css3dRendererRef.current || !webglRendererRef.current) return

        const container = containerRef.current

        // Show CSS3D renderer, hide WebGL renderer
        if (webglRendererRef.current.domElement.parentNode) {
            container.removeChild(webglRendererRef.current.domElement)
        }
        if (!css3dRendererRef.current.domElement.parentNode) {
            container.appendChild(css3dRendererRef.current.domElement)
        }

        isShowingAnimationRef.current = true
    }, [])

    const showSTLModels = useCallback(() => {
        if (!containerRef.current || !css3dRendererRef.current || !webglRendererRef.current) return

        const container = containerRef.current

        // Show WebGL renderer, hide CSS3D renderer
        if (css3dRendererRef.current.domElement.parentNode) {
            container.removeChild(css3dRendererRef.current.domElement)
        }
        if (!webglRendererRef.current.domElement.parentNode) {
            container.appendChild(webglRendererRef.current.domElement)
        }

        isShowingAnimationRef.current = false
    }, [])

    useEffect(() => {
        if (!containerRef.current) return

        const container = containerRef.current

        // Get initial dimensions
        const width = container.clientWidth
        const height = container.clientHeight

        // Camera setup
        const camera = new THREE.PerspectiveCamera(75, width / height, 1, 5000)
        camera.position.set(600, 400, 1500)
        camera.lookAt(0, 0, 0)
        cameraRef.current = camera

        // Scene setup
        const scene = new THREE.Scene()
        sceneRef.current = scene

        // Create sprite image
        const image = document.createElement('img')
        image.addEventListener('load', function () {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const objects: any[] = []

            for (let i = 0; i < particlesTotal; i++) {
                const object = new CSS3DSprite(image.cloneNode() as HTMLElement)
                object.position.x = Math.random() * 4000 - 2000
                object.position.y = Math.random() * 4000 - 2000
                object.position.z = Math.random() * 4000 - 2000
                scene.add(object)
                objects.push(object)
            }

            objectsRef.current = objects
            transition()
        })

        // Create a simple colored div as sprite instead of loading external image
        image.src = 'data:image/svg+xml;base64,' + btoa(`
            <svg width="16" height="16" xmlns="http://www.w3.org/2000/svg">
                <circle cx="8" cy="8" r="6" fill="#ff69b4" opacity="0.8"/>
            </svg>
        `)

        // Generate positions for different formations
        const positions: number[] = []

        // Plane formation
        const amountX = 16
        const amountZ = 32
        const separationPlane = 150
        const offsetX = ((amountX - 1) * separationPlane) / 2
        const offsetZ = ((amountZ - 1) * separationPlane) / 2

        for (let i = 0; i < particlesTotal; i++) {
            const x = (i % amountX) * separationPlane
            const z = Math.floor(i / amountX) * separationPlane
            const y = (Math.sin(x * 0.5) + Math.sin(z * 0.5)) * 200

            positions.push(x - offsetX, y, z - offsetZ)
        }

        // Cube formation
        const amount = 8
        const separationCube = 150
        const offset = ((amount - 1) * separationCube) / 2

        for (let i = 0; i < particlesTotal; i++) {
            const x = (i % amount) * separationCube
            const y = Math.floor((i / amount) % amount) * separationCube
            const z = Math.floor(i / (amount * amount)) * separationCube

            positions.push(x - offset, y - offset, z - offset)
        }

        // Random formation
        for (let i = 0; i < particlesTotal; i++) {
            positions.push(
                Math.random() * 4000 - 2000,
                Math.random() * 4000 - 2000,
                Math.random() * 4000 - 2000
            )
        }

        // Sphere formation
        const radius = 750

        for (let i = 0; i < particlesTotal; i++) {
            const phi = Math.acos(-1 + (2 * i) / particlesTotal)
            const theta = Math.sqrt(particlesTotal * Math.PI) * phi

            positions.push(
                radius * Math.cos(theta) * Math.sin(phi),
                radius * Math.sin(theta) * Math.sin(phi),
                radius * Math.cos(phi)
            )
        }

        positionsRef.current = positions

        // CSS3D Renderer setup for animation
        const css3dRenderer = new CSS3DRenderer()
        css3dRenderer.setSize(width, height)
        css3dRendererRef.current = css3dRenderer

        // WebGL Renderer setup for STL models
        const webglRenderer = new THREE.WebGLRenderer({ antialias: true })
        webglRenderer.setSize(width, height)
        webglRenderer.setClearColor(0xf8f9fa)
        webglRenderer.shadowMap.enabled = true
        webglRenderer.shadowMap.type = THREE.PCFSoftShadowMap
        webglRendererRef.current = webglRenderer

        // Add lighting for STL models
        const ambientLight = new THREE.AmbientLight(0x404040, 1.6)
        scene.add(ambientLight)

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
        directionalLight.position.set(100, 100, 50)
        directionalLight.castShadow = true
        directionalLight.shadow.mapSize.width = 2048
        directionalLight.shadow.mapSize.height = 2048
        scene.add(directionalLight)

        // Start with animation (CSS3D renderer)
        container.appendChild(css3dRenderer.domElement)

        // Controls setup (initially using CSS3D renderer)
        const controls = new OrbitControls(camera, css3dRenderer.domElement)

        // Configure controls for intuitive interaction
        controls.enableDamping = true
        controls.dampingFactor = 0.05
        controls.rotateSpeed = 0.5
        controls.zoomSpeed = 1.0
        controls.panSpeed = 0.8
        controls.enableZoom = true
        controls.enableRotate = true
        controls.enablePan = true
        controls.autoRotate = false
        controls.target.set(0, 0, 0)

        // Add zoom-only interaction: disable rotation while zooming
        let zoomTimeout: NodeJS.Timeout | null = null
        const handleZoomStart = () => {
            controls.enableRotate = false
            if (zoomTimeout) clearTimeout(zoomTimeout)
        }

        const handleZoomEnd = () => {
            zoomTimeout = setTimeout(() => {
                controls.enableRotate = true
            }, 150) // Re-enable rotation 150ms after zoom ends
        }

        // Listen for wheel events (zoom)
        css3dRenderer.domElement.addEventListener('wheel', handleZoomStart)
        css3dRenderer.domElement.addEventListener('wheel', handleZoomEnd)

        controlsRef.current = controls

        // Animation loop
        const animate = () => {
            animationIdRef.current = requestAnimationFrame(animate)

            TWEEN.update()
            controls.update()

            if (isShowingAnimationRef.current) {
                // Animation mode - update particle animations
                const time = performance.now()
                const objects = objectsRef.current

                for (let i = 0, l = objects.length; i < l; i++) {
                    const object = objects[i]
                    if (!object) continue

                    const scale = Math.sin((Math.floor(object.position.x) + time) * 0.002) * 0.3 + 1
                    object.scale.set(scale, scale, scale)
                }

                css3dRenderer.render(scene, camera)
            } else {
                // STL mode - render with WebGL
                webglRenderer.render(scene, camera)
            }
        }
        animate()

        // Set up resize observer
        const resizeObserver = new ResizeObserver(() => {
            updateSize()
        })
        resizeObserver.observe(container)

        // Cleanup
        return () => {
            if (animationIdRef.current) {
                cancelAnimationFrame(animationIdRef.current)
            }
            resizeObserver.disconnect()

            // Remove event listeners
            css3dRenderer.domElement.removeEventListener('wheel', handleZoomStart)
            css3dRenderer.domElement.removeEventListener('wheel', handleZoomEnd)

            // Remove both renderers if they exist
            if (container && css3dRenderer.domElement && css3dRenderer.domElement.parentNode) {
                container.removeChild(css3dRenderer.domElement)
            }
            if (container && webglRenderer.domElement && webglRenderer.domElement.parentNode) {
                container.removeChild(webglRenderer.domElement)
            }

            if (controlsRef.current) {
                controlsRef.current.dispose()
            }
        }
    }, [updateSize, transition, particlesTotal])

    // Effect to handle switching between animation and STL display
    useEffect(() => {
        if (selectedFiles.length > 0) {
            // Load and display STL files
            loadSTLFiles(selectedFiles).then(() => {
                showSTLModels()

                // Update controls to use WebGL renderer
                if (controlsRef.current && webglRendererRef.current) {
                    controlsRef.current.dispose()
                    const camera = cameraRef.current
                    if (camera) {
                        const controls = new OrbitControls(camera, webglRendererRef.current.domElement)

                        // Configure controls for intuitive interaction
                        controls.enableDamping = true
                        controls.dampingFactor = 0.05
                        controls.rotateSpeed = 0.5
                        controls.zoomSpeed = 1.0
                        controls.panSpeed = 0.8
                        controls.enableZoom = true
                        controls.enableRotate = true
                        controls.enablePan = true
                        controls.autoRotate = false

                        // Add zoom-only interaction: disable rotation while zooming
                        let zoomTimeout: NodeJS.Timeout | null = null
                        const handleZoomStart = () => {
                            controls.enableRotate = false
                            if (zoomTimeout) clearTimeout(zoomTimeout)
                        }

                        const handleZoomEnd = () => {
                            zoomTimeout = setTimeout(() => {
                                controls.enableRotate = true
                            }, 150) // Re-enable rotation 150ms after zoom ends
                        }

                        // Listen for wheel events (zoom)
                        webglRendererRef.current.domElement.addEventListener('wheel', handleZoomStart)
                        webglRendererRef.current.domElement.addEventListener('wheel', handleZoomEnd)

                        controlsRef.current = controls
                    }
                }
            })
        } else {
            // Clear STL meshes and show animation
            if (sceneRef.current) {
                stlMeshesRef.current.forEach(mesh => {
                    sceneRef.current!.remove(mesh)
                })
                stlMeshesRef.current = []
            }

            showAnimation()

            // Update controls to use CSS3D renderer
            if (controlsRef.current && css3dRendererRef.current) {
                controlsRef.current.dispose()
                const camera = cameraRef.current
                if (camera) {
                    const controls = new OrbitControls(camera, css3dRendererRef.current.domElement)

                    // Configure controls for intuitive interaction
                    controls.enableDamping = true
                    controls.dampingFactor = 0.05
                    controls.rotateSpeed = 0.5
                    controls.zoomSpeed = 1.0
                    controls.panSpeed = 0.8
                    controls.enableZoom = true
                    controls.enableRotate = true
                    controls.enablePan = true
                    controls.autoRotate = false
                    controls.target.set(0, 0, 0)

                    // Add zoom-only interaction: disable rotation while zooming
                    let zoomTimeout: NodeJS.Timeout | null = null
                    const handleZoomStart = () => {
                        controls.enableRotate = false
                        if (zoomTimeout) clearTimeout(zoomTimeout)
                    }

                    const handleZoomEnd = () => {
                        zoomTimeout = setTimeout(() => {
                            controls.enableRotate = true
                        }, 150) // Re-enable rotation 150ms after zoom ends
                    }

                    // Listen for wheel events (zoom)
                    css3dRendererRef.current.domElement.addEventListener('wheel', handleZoomStart)
                    css3dRendererRef.current.domElement.addEventListener('wheel', handleZoomEnd)

                    controlsRef.current = controls
                }
            }

            // Reset camera position for animation
            if (cameraRef.current) {
                cameraRef.current.position.set(600, 400, 1500)
                if (controlsRef.current) {
                    controlsRef.current.target.set(0, 0, 0)
                    controlsRef.current.update()
                }
            }
        }
    }, [selectedFiles, loadSTLFiles, showAnimation, showSTLModels])

    return (
        <div className="w-full h-96 bg-white rounded-lg shadow-lg border border-gray-200 overflow-hidden">
            <div ref={containerRef} className="w-full h-full" />
        </div>
    )
}
