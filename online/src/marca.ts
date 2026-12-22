// Marca do Pif Royale: logo que muda nas datas (Natal e Ano Novo), banner e o cartaz "Mesa aberta".
import logoNormal from '../logo.webp'
import logoNatal from '../logo-natal.webp'
import logoAnoNovo from '../logo-ano-novo.webp'
import banner from '../banner.webp'
import mesaAberta from '../mesa-aberta.webp'

export type Epoca = 'natal' | 'ano-novo' | null

/** Natal: 1 a 26 de dezembro. Ano Novo: 27 de dezembro a 6 de janeiro. No resto do ano, o logo normal. */
export function epoca(d = new Date()): Epoca {
  const mes = d.getMonth() + 1
  const dia = d.getDate()
  if (mes === 12 && dia <= 26) return 'natal'
  if ((mes === 12 && dia >= 27) || (mes === 1 && dia <= 6)) return 'ano-novo'
  return null
}

export function logoDoDia(d = new Date()): string {
  const e = epoca(d)
  return e === 'natal' ? logoNatal : e === 'ano-novo' ? logoAnoNovo : logoNormal
}

export const fraseDaEpoca = (d = new Date()) => (epoca(d) === 'natal' ? '🎄 Feliz Natal!' : epoca(d) === 'ano-novo' ? '🎆 Feliz Ano Novo!' : '')

export { banner, mesaAberta }
