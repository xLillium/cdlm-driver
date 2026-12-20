// Stand one metre in front of each entrance, facing its door. Positions
// share the road survey frame (+X east, +Z south, Y metres NGF). The atlas
// and the on-foot interaction both use these points.
export const doorways=[
  // Courtyard turret 5, middle oak door (landmark_chateau.py, courtyard_door).
  {id:'chateau',name:'Château de Langeais',x:14.098,y:49.739,z:-23.428,yaw:-1.908,width:1.228,height:2.113},
  // Central opening on the parvis, at the top of the station steps.
  {id:'gare',name:'Gare de Langeais',x:352.363,y:44.199,z:57.461,yaw:-2.726,width:1.69,height:2.893,recess:.09},
  // Recessed entrance on Rue Charles VIII and south bay on place de Brosse.
  {id:'bakery',name:'Boulangerie de l’Église',x:-1.182,y:42.607,z:-113.930,yaw:1.865,width:1.18,height:2.35,recess:1.79},
  {id:'optician',name:'Langeais Optique',x:40.740,y:42.664,z:-49.116,yaw:-.266,width:.98,height:2.02,recess:.12}
]
