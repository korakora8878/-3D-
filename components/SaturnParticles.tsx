import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SATURN_COLORS, PARTICLE_COUNT } from '../constants';

interface SaturnParticlesProps {
  isExploded: boolean;
  expansionFactor: number; // 0 to 1 (0 = closed/formed, 1 = open/exploded)
}

const SaturnParticles: React.FC<SaturnParticlesProps> = ({ isExploded, expansionFactor }) => {
  const pointsRef = useRef<THREE.Points>(null);
  
  // Generate particles once
  const { positions, colors, initialPositions, targetExplosionPositions } = useMemo(() => {
    const pos = new Float32Array(PARTICLE_COUNT * 3);
    const col = new Float32Array(PARTICLE_COUNT * 3);
    const initPos = new Float32Array(PARTICLE_COUNT * 3); // The formed Saturn state
    const targetExpPos = new Float32Array(PARTICLE_COUNT * 3); // The random explosion state

    const planetColor = new THREE.Color(SATURN_COLORS.planet);
    const ringInnerColor = new THREE.Color(SATURN_COLORS.ringInner);
    const ringOuterColor = new THREE.Color(SATURN_COLORS.ringOuter);
    const dustColor = new THREE.Color(SATURN_COLORS.dust);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      let x, y, z;
      let r, g, b;

      // 30% Planet, 70% Rings
      if (Math.random() < 0.3) {
        // Sphere (Planet)
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos((Math.random() * 2) - 1);
        const radius = 1.5 + Math.random() * 0.1;

        x = radius * Math.sin(phi) * Math.cos(theta);
        y = radius * Math.sin(phi) * Math.sin(theta);
        z = radius * Math.cos(phi);

        r = planetColor.r;
        g = planetColor.g;
        b = planetColor.b;
      } else {
        // Rings (Disc)
        const angle = Math.random() * Math.PI * 2;
        // Ring radius between 2.2 and 5
        const radius = 2.2 + Math.random() * 2.8; 
        
        x = radius * Math.cos(angle);
        z = radius * Math.sin(angle);
        y = (Math.random() - 0.5) * 0.1; // Very thin vertically

        // Color gradient based on radius
        const t = (radius - 2.2) / 2.8;
        const mixedColor = ringInnerColor.clone().lerp(ringOuterColor, t);
        
        // Add some noise
        if (Math.random() > 0.9) {
           mixedColor.lerp(dustColor, 0.5);
        }

        r = mixedColor.r;
        g = mixedColor.g;
        b = mixedColor.b;
      }

      // Set Initial (Formed) Positions
      initPos[i * 3] = x;
      initPos[i * 3 + 1] = y;
      initPos[i * 3 + 2] = z;

      // Set Target (Exploded) Positions
      // Scatter randomly outwards
      const explodeDir = new THREE.Vector3(x, y, z).normalize();
      const explodeDist = 5 + Math.random() * 15; // Scatter far
      targetExpPos[i * 3] = explodeDir.x * explodeDist;
      targetExpPos[i * 3 + 1] = explodeDir.y * explodeDist;
      targetExpPos[i * 3 + 2] = explodeDir.z * explodeDist;

      // Initialize current positions to formed state
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      col[i * 3] = r;
      col[i * 3 + 1] = g;
      col[i * 3 + 2] = b;
    }

    return {
      positions: pos,
      colors: col,
      initialPositions: initPos,
      targetExplosionPositions: targetExpPos
    };
  }, []);

  useFrame((state) => {
    if (!pointsRef.current) return;

    const geometry = pointsRef.current.geometry;
    const positionsAttribute = geometry.attributes.position;
    
    // Slow rotation
    pointsRef.current.rotation.y += 0.001;
    pointsRef.current.rotation.z = 0.2; // Tilt

    // Animate particles based on expansionFactor
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const ix = i * 3;
      const iy = i * 3 + 1;
      const iz = i * 3 + 2;

      const startX = initialPositions[ix];
      const startY = initialPositions[iy];
      const startZ = initialPositions[iz];

      const endX = targetExplosionPositions[ix];
      const endY = targetExplosionPositions[iy];
      const endZ = targetExplosionPositions[iz];

      // Current interpolation
      // We add some Perlin-like noise using sine waves for "breathing" when static
      const time = state.clock.getElapsedTime();
      const breathing = Math.sin(time * 2 + ix) * 0.02 * (1 - expansionFactor);

      // Lerp logic
      // We map expansionFactor (0-1) to the position
      const x = THREE.MathUtils.lerp(startX, endX, expansionFactor) + breathing;
      const y = THREE.MathUtils.lerp(startY, endY, expansionFactor) + breathing;
      const z = THREE.MathUtils.lerp(startZ, endZ, expansionFactor) + breathing;

      positionsAttribute.setXYZ(i, x, y, z);
    }
    
    positionsAttribute.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={positions.length / 3}
          array={positions}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-color"
          count={colors.length / 3}
          array={colors}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.05}
        vertexColors
        transparent
        opacity={0.8}
        blending={THREE.AdditiveBlending}
        sizeAttenuation={true}
      />
    </points>
  );
};

export default SaturnParticles;
