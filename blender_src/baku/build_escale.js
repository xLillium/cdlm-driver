import {publish} from './atelier.js'
import {toue,amarres,futreau} from './batellerie.js'
import {guinguette} from './guinguette.js'
import {caravane} from './caravane.js'
import {camping} from './bivouac.js'
import {tente} from './tente.js'
const [cafe,lights]=guinguette()
const second=tente(0xb45834)
second.name='TenteOcre'
return await publish([
  [toue(),[0,0,0]],[futreau(),[-10.3,1.6,0]],[amarres(),[0,0,0]],
  [cafe,[0,18,0]],[lights,[0,18,0]],[caravane(),[-9,17,-.2]],
  [tente(),[-9,9,0]],[second,[-12,9,0]],[camping(),[-9,13,0]]
],'escale')
