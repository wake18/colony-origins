"use strict";

window.Farming = (() => {
  const GROWTH_PER_SECOND = 100 / 180;

  function update(dt,speed=1) {
    if(!window.Construction)return;
    const researchModifier=window.Research?Research.getModifier("cropGrowth"):1;
    const amount=Math.max(0,Number(dt)||0)*Math.max(0,Number(speed)||0)*GROWTH_PER_SECOND*researchModifier;
    if(amount<=0)return;
    for(const plot of Construction.getAll().filter(b=>b.type==="farmPlot"&&b.built&&b.growth<100)) {
      Construction.updateFarmPlot(plot.id,amount);
    }
  }

  function getMaturePlots() {
    if(!window.Construction)return [];
    return Construction.getAll().filter(b=>b.type==="farmPlot"&&b.built&&b.growth>=100);
  }

  function isMature(id) {
    const plot=Construction.getById(id);
    return Boolean(plot&&plot.type==="farmPlot"&&plot.growth>=100);
  }

  function harvest(id) {
    if(!window.Construction||!window.Food)return false;
    const crop=Construction.harvestFarmPlot(id);
    if(!crop)return false;
    return Boolean(Food.add(crop.type,crop.amount));
  }

  function getStatistics() {
    const plots=Construction?Construction.getAll().filter(b=>b.type==="farmPlot"):[];
    return {plots:plots.length,mature:plots.filter(p=>p.growth>=100).length,growing:plots.filter(p=>p.growth<100).length};
  }

  function reset() {}
  return {update,getMaturePlots,isMature,harvest,getStatistics,reset};
})();
