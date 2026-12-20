


import { COLOR as C } from './design/tokens.js';
export const ACTION = {
  dash: {
    
    speed: 800,             
    duration: 0.24,         
    invincible: 0.28,       
    cooldown: 3.2,          
    doubleTapMs: 300,       
    tapMaxMs: 220,          
    tapMaxMove: 16,         
    doubleTapRadius: 56,    
    wakeEvery: 0.02,        
  },
  
  
  
  scheme: {
    default: 'streamlined',
  },
  inputBuffer: {
    ms: 100,
    note: '冲刺/技能/蓄力冷却尾部 80–120ms 内按下仍登记，冷却结束立即兑现',
  },
  charge: {
    holdFull: 1.15,         
    minHold: 0.30,          
    moveMul: 0.40,          
    cooldown: 0.60,         
    damageMin: 30,          
    damageMax: 84,          
    armoredMul: 1.40,       
    speed: 1000,            
    life: 0.95,             
    radius: 10,             
    pierce: 4,              
    aimDragMin: 18,         
    bossRange: 340,         
    autoFullTime: 2.2,     
  },
  ui: {
    dashColor: C.brassHi,
    chargeColor: C.bone,
    fullColor: C.brassHi,
  },
};
