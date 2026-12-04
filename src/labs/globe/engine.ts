import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  COASTAL_CITIES,
  computeDaylightHours,
  computeSolarDeclination,
  getCityStatus,
  latLonToXYZ,
} from './cities';
import { getEarthTextures, type EarthTexturesBundle } from './earthTexture';
import {
  ATMOSPHERE_FRAGMENT_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
  EARTH_FRAGMENT_SHADER,
  EARTH_VERTEX_SHADER,
} from './shaders';
import type { GlobeCityTelemetry, GlobeMetrics, GlobeParams } from './types';

export { GLOBE_DEFAULT_PARAMS } from './types';
export type { GlobeCityTelemetry, GlobeMetrics, GlobeParams } from './types';

const COLOR_SAFE = new THREE.Color('#34D399');
const COLOR_RISK = new THREE.Color('#FB923C');
const COLOR_SUBMERGED = new THREE.Color('#F87171');

export class GlobeEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private earthMaterial: THREE.ShaderMaterial;
  private atmosphereMaterial: THREE.ShaderMaterial;
  private cityGroup: THREE.Group;
  private cityMeshes: Map<string, THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>> =
    new Map();
  private textures: EarthTexturesBundle;
  private sunLongitudeRad = 0.7;

  private flyTarget: THREE.Vector3 | null = null;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.textures = getEarthTextures();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(0x05080d, 1);

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(42, Math.max(1, width) / Math.max(1, height), 0.1, 100);
    // Initial view framing Europe, Africa and the Americas
    const [ix, iy, iz] = latLonToXYZ(24, -15, 2.85);
    this.camera.position.set(ix, iy, iz);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.48;
    this.controls.maxDistance = 4.6;
    this.controls.rotateSpeed = 0.65;

    // Cancel camera fly-to as soon as user drags manually
    this.controls.addEventListener('start', () => {
      this.flyTarget = null;
    });

    // Starfield background
    const starPositions = new Float32Array(1200 * 3);
    for (let i = 0; i < 1200; i++) {
      const r = 18 + Math.random() * 24;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.065,
      transparent: true,
      opacity: 0.6,
    });
    this.scene.add(new THREE.Points(starGeo, starMat));

    // Earth sphere with custom GPU heightmap + solar shader
    const sunDir = new THREE.Vector3(1, 0.3, 0.5).normalize();
    this.earthMaterial = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERTEX_SHADER,
      fragmentShader: EARTH_FRAGMENT_SHADER,
      uniforms: {
        uHeightMap: { value: this.textures.heightTexture },
        uNightMap: { value: this.textures.nightTexture },
        uSunDir: { value: sunDir.clone() },
        uSeaLevel: { value: 0.0 },
        uAxialTilt: { value: 23.5 },
        uShowClimate: { value: 1.0 },
      },
    });
    const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), this.earthMaterial);
    this.scene.add(earthMesh);

    // Atmospheric Fresnel rim shell
    this.atmosphereMaterial = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERTEX_SHADER,
      fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
      uniforms: {
        uSunDir: { value: sunDir.clone() },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const atmosphereMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.065, 64, 48),
      this.atmosphereMaterial,
    );
    this.scene.add(atmosphereMesh);

    // Subtle polar axis rod
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.22, 0),
      new THREE.Vector3(0, 1.22, 0),
    ]);
    const axisMat = new THREE.LineBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.35,
    });
    this.scene.add(new THREE.Line(axisGeo, axisMat));

    // Coastal city pins
    this.cityGroup = new THREE.Group();
    const pinGeo = new THREE.SphereGeometry(0.015, 12, 10);
    for (const city of COASTAL_CITIES) {
      const [x, y, z] = latLonToXYZ(city.lat, city.lon, 1.012);
      const mat = new THREE.MeshBasicMaterial({ color: COLOR_SAFE.clone() });
      const pin = new THREE.Mesh(pinGeo, mat);
      pin.position.set(x, y, z);
      this.cityGroup.add(pin);
      this.cityMeshes.set(city.id, pin);
    }
    this.scene.add(this.cityGroup);
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  flyTo(lat: number, lon: number, distance = 2.05): void {
    const [x, y, z] = latLonToXYZ(lat, lon, distance);
    this.flyTarget = new THREE.Vector3(x, y, z);
  }

  resetCamera(): void {
    this.flyTo(24, -15, 2.85);
  }

  update(params: GlobeParams, running: boolean, speed: number, dtSec: number): void {
    if (this.disposed) return;

    if (running && params.autoRotate && !this.flyTarget) {
      this.sunLongitudeRad += dtSec * 0.16 * speed;
    }

    const declDeg = computeSolarDeclination(params.dayOfYear, params.axialTilt);
    const declRad = (declDeg * Math.PI) / 180;

    const sunDir = new THREE.Vector3(
      Math.cos(declRad) * Math.cos(this.sunLongitudeRad),
      Math.sin(declRad),
      Math.cos(declRad) * Math.sin(this.sunLongitudeRad),
    ).normalize();

    this.earthMaterial.uniforms.uSunDir.value.copy(sunDir);
    this.earthMaterial.uniforms.uSeaLevel.value = params.seaLevel;
    this.earthMaterial.uniforms.uAxialTilt.value = params.axialTilt;
    this.earthMaterial.uniforms.uShowClimate.value = params.showClimateLines ? 1.0 : 0.0;
    this.atmosphereMaterial.uniforms.uSunDir.value.copy(sunDir);

    this.cityGroup.visible = params.showCities;
    if (params.showCities) {
      for (const city of COASTAL_CITIES) {
        const mesh = this.cityMeshes.get(city.id);
        if (!mesh) continue;
        const status = getCityStatus(city.elevationM, params.seaLevel);
        mesh.material.color.copy(
          status === 'submerged' ? COLOR_SUBMERGED : status === 'risk' ? COLOR_RISK : COLOR_SAFE,
        );
      }
    }

    // Smooth orbital camera fly-to
    if (this.flyTarget) {
      this.camera.position.lerp(this.flyTarget, Math.min(1, dtSec * 4.5));
      if (this.camera.position.distanceTo(this.flyTarget) < 0.015) {
        this.camera.position.copy(this.flyTarget);
        this.flyTarget = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  getMetrics(params: GlobeParams): GlobeMetrics {
    const landPercent = this.textures.computeLandPercent(params.seaLevel);
    const declDeg = computeSolarDeclination(params.dayOfYear, params.axialTilt);
    let submergedCities = 0;
    let atRiskCities = 0;

    const cities: GlobeCityTelemetry[] = COASTAL_CITIES.map((c) => {
      const status = getCityStatus(c.elevationM, params.seaLevel);
      if (status === 'submerged') submergedCities++;
      else if (status === 'risk') atRiskCities++;
      return {
        ...c,
        marginM: c.elevationM - params.seaLevel,
        status,
      };
    });

    return {
      landPercent,
      oceanPercent: 100 - landPercent,
      solarDeclinationDeg: declDeg,
      daylightNorth40: computeDaylightHours(40, declDeg),
      daylightNorth66: computeDaylightHours(66.5, declDeg),
      submergedCities,
      atRiskCities,
      cities,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.controls.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.renderer.dispose();
  }
}
