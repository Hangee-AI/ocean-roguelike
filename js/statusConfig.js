



export const STATUS = {
  
  burn: {
    time: 2.4,          
    dps: 1.8,           
    tick: 0.4,          
    oilMul: 2.0,        
    evoMul: 1.35,       
    oilBurnMul: 1.8,    
    maxStacks: 1,
  },
  
  wet: {
    time: 5.0,          
    maxStacks: 3,       
    stackTime: 1.2,     
    evoExtra: 1,        
  },
  
  shock: {
    time: 2.0,          
    chainRadius: 132,   
    chainMax: 3,        
    chainMul: 0.62,     
    chainFalloff: 0.78, 
    wetDmgMul: 1.25,    
    evoChain: 1,        
    evoRadius: 1.2,     
  },
  
  chill: {
    time: 1.2,          
    slow: 0.45,         
    freezeRate: 0.55,   
    wetStackRate: 0.18, 
    freezeTime: 1.15,   
    evoRate: 1.5,       
    decay: 0.5,         
  },
  
  oil: {
    time: 5.5,          
    slowT: 0.3,         
    igniteRadius: 118,  
    igniteDmg: 28,      
    igniteBurn: 2.2,    
    evoPoolR: 96,       
    evoPoolTime: 4.0,   
    poolTick: 0.55,     
    poolSlow: 0.55,     
    poolIgniteR: 108,   
  },
  
  shatter: {
    threshold: 14,      
    dmgMul: 1.3,        
    aoe: 58,            
    aoeDmg: 16,         
    evoMul: 1.2,        
  },
  
  text: { cd: 0.9, life: 0.8 },
};
