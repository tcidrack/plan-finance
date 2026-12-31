import { describe, it, expect } from 'vitest'
import { summarize, summarizeRange, nextMonth, todayBR } from './calc.js'

const settings = { opening_balance: 100, opening_date: '2026-10-16' }
const tx = (date, type, amount, extra = {}) => ({ date, type, amount, status: 'pending', method: 'Pix', ...extra })

describe('summarize', () => {
  it('ignora Vale iFood nos totais e no saldo', () => {
    const rows = [tx('2026-11-01', 'income', 1000), tx('2026-11-10', 'expense', 200), tx('2026-11-15', 'expense', 150, { method: 'Vale iFood' })]
    const s = summarize(rows, settings, '2026-11')
    expect(s.expense).toBe(200)
    expect(s.projected).toBe(900)
  })
  it('só conta no saldo o que é a partir da data do saldo inicial', () => {
    const rows = [tx('2026-10-09', 'expense', 50, { status: 'paid' }), tx('2026-10-20', 'expense', 30)]
    const s = summarize(rows, settings, '2026-10')
    expect(s.expense).toBe(80) // aparece no mês
    expect(s.projected).toBe(70) // mas o anterior a 16/10 não mexe no saldo
  })
  it('saldo que veio é o saldo real dos meses anteriores; o pendente fica separado', () => {
    const rows = [
      tx('2026-10-20', 'income', 50, { status: 'paid' }),
      tx('2026-10-25', 'expense', 30),
      tx('2026-11-05', 'expense', 20),
    ]
    const s = summarize(rows, settings, '2026-11')
    expect(s.carry).toBe(150)
    expect(s.overdue).toBe(-30)
    expect(s.projected).toBe(100) // o previsto continua descontando o pendente
    expect(s.projected).toBe(s.carry + s.overdue + s.result)
  })
  it('planejados contam no saldo e aparecem separados', () => {
    const rows = [tx('2026-11-01', 'income', 1000), tx('2026-11-10', 'expense', 200), tx('2026-11-20', 'expense', 300, { planned: true })]
    const s = summarize(rows, settings, '2026-11')
    expect(s.planned).toBe(300)
    expect(s.projected).toBe(600)
  })
})

describe('summarizeRange', () => {
  it('soma receitas e despesas só dentro do intervalo, com as duas pontas inclusivas', () => {
    const rows = [
      tx('2026-11-30', 'expense', 10), // antes de from: não entra no período
      tx('2026-12-01', 'expense', 100), // exatamente em from
      tx('2026-12-15', 'expense', 200), // exatamente em to
      tx('2026-12-16', 'expense', 999), // depois de to
      tx('2026-12-05', 'income', 500),
    ]
    const s = summarizeRange(rows, settings, '2026-12-01', '2026-12-15')
    expect(s.expense).toBe(300)
    expect(s.income).toBe(500)
  })
  it('cruza meses e calcula o saldo previsto no fim do período', () => {
    const rows = [
      tx('2026-11-01', 'income', 1000, { status: 'paid' }),
      tx('2026-11-20', 'expense', 300),
      tx('2026-12-10', 'expense', 500),
      tx('2027-01-05', 'expense', 700), // depois do período
    ]
    const s = summarizeRange(rows, settings, '2026-11-25', '2026-12-15')
    expect(s.start).toBe(100 + 1000) // saldo inicial + só o pago/recebido antes de 25/11
    expect(s.overdue).toBe(-300)
    expect(s.expense).toBe(500)
    expect(s.projectedEnd).toBe(800 - 500)
    expect(s.gap).toBe(300)
  })
  it('gap negativo quando o saldo não cobre as despesas até a data', () => {
    const rows = [tx('2026-12-10', 'expense', 500), tx('2026-12-12', 'expense', 200)]
    const s = summarizeRange(rows, settings, '2026-12-01', '2026-12-15')
    expect(s.gap).toBe(100 - 700)
    expect(s.gap).toBeLessThan(0)
  })
  it('ignora Vale iFood e lançamentos antes da data do saldo inicial', () => {
    const rows = [
      tx('2026-12-02', 'expense', 150, { method: 'Vale iFood' }),
      tx('2026-10-01', 'expense', 80), // antes de opening_date (2026-10-16)
      tx('2026-12-03', 'expense', 40),
    ]
    const s = summarizeRange(rows, settings, '2026-12-01', '2026-12-15')
    expect(s.expense).toBe(40)
    expect(s.start).toBe(100)
  })
  it('planejados contam no saldo e aparecem separados', () => {
    const rows = [tx('2026-12-02', 'expense', 300, { planned: true })]
    const s = summarizeRange(rows, settings, '2026-12-01', '2026-12-15')
    expect(s.planned).toBe(300)
    expect(s.projectedEnd).toBe(100 - 300)
  })
})

it('todayBR usa o horário de Brasília, não UTC', () => {
  expect(todayBR(new Date('2026-12-31T00:30:00Z'))).toBe('2026-12-30') // 21h30 do dia 30
  expect(todayBR(new Date('2026-12-31T03:00:00Z'))).toBe('2026-12-31') // meia-noite
})

it('nextMonth vira o ano', () => expect(nextMonth('2026-12')).toBe('2027-01'))
