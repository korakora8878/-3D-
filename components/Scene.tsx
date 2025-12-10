import React from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import SaturnParticles from './SaturnParticles';

interface SceneProps {
  expansionFactor: number;
}

const Scene: React.FC<SceneProps> = ({ expansionFactor }) => {
  return (
    <div className="w-full h-full absolute inset-0 z-0 bg-black">
      <Canvas camera={{ position: [0, 5, 12], fov: 60 }}>
        <color attach="background" args={['#050505']} />
        
        <ambientLight intensity={0.5} />
        <pointLight position={[10, 10, 10]} intensity={1} />
        
        <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
        
        <SaturnParticles 
          isExploded={expansionFactor > 0.5} 
          expansionFactor={expansionFactor} 
        />
        
        <OrbitControls 
          enableZoom={false} 
          enablePan={false} 
          autoRotate={false}
          maxPolarAngle={Math.PI / 1.5}
          minPolarAngle={Math.PI / 3}
        />
      </Canvas>
    </div>
  );
};

export default Scene;
