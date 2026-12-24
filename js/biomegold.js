







export const STRAIT_GOLD = {
  
  objective: {
    markerR: 46,
    nudgeAt: 20,
    score: 110,
    items: ['repair', 'powder'],
    heal: 0.06,
  },
  
  shatter: {
    radius: 132,        
    fishDamage: 26,     
    fishSlow: 1.6,      
    pushRadius: 150,    
    push: 190,          
    hurtRadius: 76,     
    shipDamage: 0.035,  
    crackRadius: 1.6,   
    burstTime: 0.6,
  },
};


export const GRAVEYARD_GOLD = {
  
  objective: {
    markerR: 50,
    nudgeAt: 20,
    score: 130,
    items: ['repair'],
    heal: 0.05,
  },
  
  salvage: {
    hold: 1.8,          
    cd: 24,             
    moveMax: 132,       
    lureRadius: 230,    
    lureSpeed: 24,      
    deepAt: 2,          
    deepWarn: 1.2,      
    deepDamage: 0.05,   
    extraItems: 1,      
    driftEvery: 16,     
    driftMax: 3,        
  },
};


export const TRENCH_GOLD = {
  
  objective: {
    radius: 88,
    hold: 1.35,
    holdDecay: 1.1,
    markerR: 46,
    nudgeAt: 20,
    score: 130,
    items: ['repair', 'ghost'],
    heal: 0.05,
    escapePush: 260,    
  },
  
  fall: {
    radius: 96,         
    shockRadius: 160,   
    push: 210,          
    debrisR: 30,        
    debrisLife: 10,     
  },
};


export const REEF_GOLD = {
  
  objective: {
    radius: 96,
    hold: 1.5,
    holdDecay: 1.4,
    markerR: 46,
    nudgeAt: 20,
    score: 120,
    items: ['repair', 'sail'],
    heal: 0.05,
  },
  
  coral: {
    blockMul: 0.9,      
    sporeRadius: 116,
    sporeTime: 2.6,
    sporeDps: 0.0024,   
    sporeFishDps: 5,   
    sporeSlow: 0.3,     
    sporeCd: 3.8,       
    triggerRadius: 28,  
    fishAvoid: 0.8,    
  },
  shallow: {
    shipSlow: 0.78,     
    fishSlow: 0.76,     
  },
  gap: {
    basePush: 26,       
    boostedPush: 54,    
    baseArc: 0.5,       
    boostedArc: 0.72,   
  },
};
