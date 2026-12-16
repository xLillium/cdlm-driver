// Drain the same ordered survey in the synchronous tools and the game.
// Yield only at complete batches, never midway through a triangle or an
// RNG decision. The caller budgets wall time and owns loader progress.
export function surveySteps(steps,yieldFrame){
  if(yieldFrame)return sliced(steps,yieldFrame)
  let step
  do{step=steps.next()}while(!step.done)
  return step.value
}

async function sliced(steps,yieldFrame){
  for(;;){
    const step=steps.next()
    if(step.done)return step.value
    await yieldFrame()
  }
}
