export const EARTH_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const EARTH_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uHeightMap;
  uniform sampler2D uNightMap;
  uniform vec3 uSunDir;
  uniform float uSeaLevel;     // meters: -120..+70
  uniform float uAxialTilt;    // degrees: 0..85
  uniform float uShowClimate;  // 0 or 1 (Tropics & Polar circles)

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  float decodeElevation(float encoded) {
    float signedVal = (encoded * 255.0 - 128.0) / 127.0;
    return sign(signedVal) * pow(abs(signedVal), 2.2222) * 3200.0;
  }

  void main() {
    vec4 tex = texture2D(uHeightMap, vUv);
    float elevM = decodeElevation(tex.r);
    float aridity = tex.b;
    float latDeg = (vUv.y - 0.5) * 180.0;
    float absLat = abs(latDeg);

    // Relative altitude above current dynamic sea level
    float relAlt = elevM - uSeaLevel;
    bool isOcean = relAlt < 0.0;

    // Subtle elevation-derived bump shading
    float hR = decodeElevation(texture2D(uHeightMap, vUv + vec2(0.0012, 0.0)).r);
    float hU = decodeElevation(texture2D(uHeightMap, vUv + vec2(0.0, 0.0024)).r);
    float slope = clamp((hR - elevM) * 0.0022 + (hU - elevM) * 0.0022, -0.18, 0.18);

    vec3 surfaceColor;

    if (isOcean) {
      // Bathymetric gradient: deep abyssal blue to shallow continental shelf turquoise
      float depth = clamp(-relAlt / 1200.0, 0.0, 1.0);
      vec3 deepOcean = vec3(0.025, 0.075, 0.155);
      vec3 midOcean = vec3(0.045, 0.165, 0.29);
      vec3 shallowShelf = vec3(0.095, 0.34, 0.45);
      surfaceColor = mix(shallowShelf, midOcean, smoothstep(0.0, 0.22, depth));
      surfaceColor = mix(surfaceColor, deepOcean, smoothstep(0.18, 0.85, depth));

      // Crisp shoreline foam highlight
      float foam = smoothstep(-7.0, 0.0, relAlt);
      surfaceColor = mix(surfaceColor, vec3(0.42, 0.78, 0.90), foam * 0.45);
    } else {
      // Biome coloring driven by latitude, aridity, and elevation
      vec3 coastalLow = vec3(0.12, 0.31, 0.21);
      vec3 temperate = vec3(0.16, 0.38, 0.24);
      vec3 desert = vec3(0.56, 0.47, 0.33);
      vec3 highland = vec3(0.36, 0.33, 0.29);
      vec3 snowIce = vec3(0.84, 0.89, 0.94);

      float dryMix = smoothstep(0.36, 0.78, aridity) * (1.0 - smoothstep(42.0, 58.0, absLat));
      vec3 biome = mix(temperate, desert, dryMix);
      biome = mix(coastalLow, biome, smoothstep(0.0, 60.0, relAlt));
      biome = mix(biome, highland, smoothstep(420.0, 1300.0, relAlt));

      // Ice caps shift subtly with extreme polar latitudes or alpine peaks
      float iceLat = smoothstep(66.0, 78.0, absLat);
      float iceAlt = smoothstep(1450.0, 2300.0, relAlt);
      float iceFactor = clamp(max(iceLat, iceAlt), 0.0, 1.0);
      surfaceColor = mix(biome, snowIce, iceFactor);

      // Subtle tactile relief contrast
      surfaceColor *= (1.0 + slope * 0.7);

      // Newly exposed seabed below 0m (Ice Age land bridges!) gets distinct sandy-ochre tint
      if (elevM < 0.0) {
        float exposed = smoothstep(0.0, -35.0, elevM);
        surfaceColor = mix(surfaceColor, vec3(0.45, 0.41, 0.31), exposed * 0.65);
      }
    }

    // Highlight newly flooded lowlands when sea level > 0m
    if (isOcean && elevM > 0.0 && uSeaLevel > 1.0) {
      float floodEdge = smoothstep(-25.0, 0.0, relAlt);
      surfaceColor = mix(surfaceColor, vec3(0.14, 0.56, 0.74), floodEdge * 0.42);
    }

    // Dynamic Climate Lines: Equator, Tropics (±axialTilt), Polar Circles (±(90 - axialTilt))
    if (uShowClimate > 0.5) {
      float eqLine = smoothstep(0.48, 0.12, abs(latDeg));
      float tropicDist = abs(absLat - uAxialTilt);
      float polarDist = abs(absLat - (90.0 - uAxialTilt));

      float tropicLine = smoothstep(0.55, 0.14, tropicDist);
      float polarLine = smoothstep(0.55, 0.14, polarDist);

      surfaceColor = mix(surfaceColor, vec3(0.95, 0.97, 1.0), eqLine * 0.25);
      surfaceColor = mix(surfaceColor, vec3(0.98, 0.62, 0.28), tropicLine * 0.65);
      surfaceColor = mix(surfaceColor, vec3(0.38, 0.80, 0.98), polarLine * 0.65);
    }

    // Solar lighting + twilight scatter + night city lights
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vWorldPosition);
    float ndotl = dot(N, L);

    float dayFactor = smoothstep(-0.14, 0.18, ndotl);
    float diffuse = max(ndotl, 0.0);
    float ambient = 0.14;

    // Specular glint on oceans
    vec3 H = normalize(L + V);
    float spec = isOcean ? pow(max(dot(N, H), 0.0), 42.0) * 0.28 * dayFactor : 0.0;

    // Warm atmospheric sunset band along the terminator
    float terminator = exp(-pow((ndotl + 0.02) / 0.11, 2.0));
    vec3 twilightTint = vec3(0.88, 0.42, 0.18) * terminator * 0.22;

    // Night side color + city lights (only where still above water!)
    vec3 nightBase = surfaceColor * vec3(0.11, 0.14, 0.22);
    vec3 cityLights = texture2D(uNightMap, vUv).rgb * (isOcean ? 0.06 : 1.05);
    float nightMask = 1.0 - dayFactor;

    vec3 dayColor = surfaceColor * (ambient + diffuse * 0.95) + vec3(spec);
    vec3 finalColor = mix(nightBase + cityLights * nightMask, dayColor, dayFactor) + twilightTint;

    // Subtle atmospheric rim on sunlit limb
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    finalColor += vec3(0.24, 0.56, 0.95) * fresnel * (0.28 + 0.45 * dayFactor);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

export const ATMOSPHERE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const ATMOSPHERE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec3 uSunDir;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPosition);
    vec3 L = normalize(uSunDir);

    float rim = pow(clamp(0.62 - dot(N, V), 0.0, 1.0), 2.8);
    float sunSide = smoothstep(-0.35, 0.55, dot(N, L));
    float alpha = rim * (0.22 + 0.62 * sunSide);

    vec3 col = mix(vec3(0.14, 0.34, 0.68), vec3(0.36, 0.72, 1.0), sunSide);
    gl_FragColor = vec4(col, alpha);
  }
`;
