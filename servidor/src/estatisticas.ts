// Contador do Pif Royale (só números, nada pessoal) para o painel do Tom.
// Guarda: celulares que abriram o app (por um código aleatório, sem nome), mesas, jogadores, mãos e treinos.
import { DurableObject } from 'cloudflare:workers'

export type Origem = 'app' | 'navegador' | 'wifi'
export const ORIGENS: Origem[] = ['app', 'navegador', 'wifi']
export const CONTADORES = ['mesas', 'jogadores', 'maos', 'treinos'] as const
export type Contador = (typeof CONTADORES)[number]

/** Dia no horário de Brasília (UTC-3), tipo 2026-12-22. */
export function diaBR(ms = Date.now()) {
  return new Date(ms - 3 * 3600_000).toISOString().slice(0, 10)
}
const diaMenos = (dias: number) => diaBR(Date.now() - dias * 86400_000)

export class Estatisticas extends DurableObject {
  private sql: SqlStorage

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never)
    this.sql = ctx.storage.sql
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS aparelhos (id TEXT PRIMARY KEY, origem TEXT, versao TEXT, primeiro TEXT, ultimo TEXT);
      CREATE TABLE IF NOT EXISTS dias_aparelhos (dia TEXT, id TEXT, origem TEXT, PRIMARY KEY (dia, id));
      CREATE TABLE IF NOT EXISTS contadores (dia TEXT, nome TEXT, valor INTEGER, PRIMARY KEY (dia, nome));
    `)
  }

  /** Um celular abriu o app/página hoje. `id` já chega embaralhado (hash). */
  async aparelho(id: string, origem: Origem, versao: string) {
    const hoje = diaBR()
    this.sql.exec(
      `INSERT INTO aparelhos (id, origem, versao, primeiro, ultimo) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET origem = excluded.origem, versao = excluded.versao, ultimo = excluded.ultimo`,
      id, origem, versao.slice(0, 20), hoje, hoje,
    )
    this.sql.exec('INSERT OR IGNORE INTO dias_aparelhos (dia, id, origem) VALUES (?, ?, ?)', hoje, id, origem)
    // limpeza: guarda só os últimos 120 dias de detalhe por dia
    if (Math.random() < 0.02) this.sql.exec('DELETE FROM dias_aparelhos WHERE dia < ?', diaMenos(120))
  }

  async contar(nome: Contador, qtd = 1) {
    this.sql.exec(
      `INSERT INTO contadores (dia, nome, valor) VALUES (?, ?, ?)
       ON CONFLICT(dia, nome) DO UPDATE SET valor = valor + excluded.valor`,
      diaBR(), nome, qtd,
    )
  }

  /** Tudo o que o painel mostra. */
  async resumo() {
    const um = <T>(q: string, ...p: unknown[]) => (this.sql.exec(q, ...p).toArray()[0] ?? {}) as T
    const unicos = (desde: string) => {
      const r: Record<string, number> = { total: 0 }
      for (const o of ORIGENS) r[o] = 0
      for (const l of this.sql.exec('SELECT origem, COUNT(DISTINCT id) AS n FROM dias_aparelhos WHERE dia >= ? GROUP BY origem', desde).toArray() as { origem: string; n: number }[]) r[l.origem] = l.n
      r.total = um<{ n: number }>('SELECT COUNT(DISTINCT id) AS n FROM dias_aparelhos WHERE dia >= ?', desde).n ?? 0
      return r
    }
    const somas = (desde: string | null) => {
      const r: Record<string, number> = {}
      for (const c of CONTADORES) r[c] = 0
      const linhas = (desde
        ? this.sql.exec('SELECT nome, SUM(valor) AS n FROM contadores WHERE dia >= ? GROUP BY nome', desde)
        : this.sql.exec('SELECT nome, SUM(valor) AS n FROM contadores GROUP BY nome')).toArray() as { nome: string; n: number }[]
      for (const l of linhas) r[l.nome] = l.n
      return r
    }
    const total: Record<string, number> = { total: 0 }
    for (const o of ORIGENS) total[o] = 0
    for (const l of this.sql.exec('SELECT origem, COUNT(*) AS n FROM aparelhos GROUP BY origem').toArray() as { origem: string; n: number }[]) { total[l.origem] = l.n; total.total += l.n }
    const novosHoje = um<{ n: number }>('SELECT COUNT(*) AS n FROM aparelhos WHERE primeiro = ?', diaBR()).n ?? 0
    const versoes = this.sql.exec(`SELECT versao, COUNT(*) AS n FROM aparelhos WHERE origem = 'app' AND ultimo >= ? GROUP BY versao ORDER BY n DESC LIMIT 6`, diaMenos(29)).toArray()
    // últimos 14 dias, dia a dia
    const dias: { dia: string; aparelhos: number; mesas: number; maos: number; treinos: number }[] = []
    for (let i = 13; i >= 0; i -= 1) {
      const dia = diaMenos(i)
      const ap = um<{ n: number }>('SELECT COUNT(*) AS n FROM dias_aparelhos WHERE dia = ?', dia).n ?? 0
      const c: Record<string, number> = {}
      for (const l of this.sql.exec('SELECT nome, valor FROM contadores WHERE dia = ?', dia).toArray() as { nome: string; valor: number }[]) c[l.nome] = l.valor
      dias.push({ dia, aparelhos: ap, mesas: c.mesas ?? 0, maos: c.maos ?? 0, treinos: c.treinos ?? 0 })
    }
    return {
      agora: new Date().toISOString(),
      aparelhos: { hoje: unicos(diaBR()), semana: unicos(diaMenos(6)), mes: unicos(diaMenos(29)), total, novosHoje },
      contadores: { hoje: somas(diaBR()), semana: somas(diaMenos(6)), mes: somas(diaMenos(29)), total: somas(null) },
      versoes,
      dias,
    }
  }
}
