import { monthAdd, round2 } from './plan.js'

export const brl = (n) =>
  Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// Data de hoje (YYYY-MM-DD) no horário de Brasília; toISOString() daria o dia seguinte à noite (UTC).
export const todayBR = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now)

export const monthOf = (date) => date.slice(0, 7)

const NAMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export const monthLabel = (m) => {
  const [y, mo] = m.split('-')
  return `${NAMES[Number(mo) - 1]} ${y}`
}
export const monthShort = (m) => {
  const [y, mo] = m.split('-')
  return `${NAMES[Number(mo) - 1].slice(0, 3)}/${y.slice(2)}`
}
export const nextMonth = (m) => monthAdd(m, 1)
export const fmtDay = (date) => date.split('-').reverse().slice(0, 2).join('/')

const signed = (t) => (t.type === 'income' ? 1 : -1) * Number(t.amount)
// Separa o que já entrou/saiu da conta (`real`) do que ficou pendente (`overdue`, receitas − despesas).
const splitPaid = (rows, ob) => ({
  real: ob + rows.filter((t) => t.status === 'paid').reduce((s, t) => s + signed(t), 0),
  overdue: round2(rows.filter((t) => t.status !== 'paid').reduce((s, t) => s + signed(t), 0)),
})

// Só entram no saldo os lançamentos a partir da data do saldo inicial.
export function summarize(allRows, settings, month) {
  // Vale iFood não sai da conta bancária: fica na lista, mas fora do saldo.
  const all = allRows.filter((t) => t.method !== 'Vale iFood')
  const od = settings.opening_date
  const ob = Number(settings.opening_balance || 0)
  const counted = all.filter((t) => t.date >= od)

  const inMonth = all.filter((t) => monthOf(t.date) === month)
  const sum = (arr, f) => arr.reduce((s, t) => s + (f(t) ? Number(t.amount) : 0), 0)

  const income = sum(inMonth, (t) => t.type === 'income')
  const expense = sum(inMonth, (t) => t.type === 'expense')
  const paidExpense = sum(inMonth, (t) => t.type === 'expense' && t.status === 'paid')
  const pendingExpense = expense - paidExpense
  const receivedIncome = sum(inMonth, (t) => t.type === 'income' && t.status === 'paid')
  // Despesas "planejadas": previsões ainda não confirmadas (contam no saldo mesmo assim).
  const planned = sum(inMonth, (t) => t.type === 'expense' && t.planned)

  const upTo = counted.filter((t) => monthOf(t.date) <= month)
  const projected = ob + upTo.reduce((s, t) => s + signed(t), 0)
  const current = ob + upTo.filter((t) => t.status === 'paid').reduce((s, t) => s + signed(t), 0)

  // Saldo que veio = saldo real dos meses anteriores; o que ficou pendente aparece em `overdue`.
  const { real: carry, overdue } = splitPaid(counted.filter((t) => monthOf(t.date) < month), ob)

  return { income, expense, paidExpense, pendingExpense, receivedIncome, planned, projected, current, carry, overdue, result: income - expense }
}

// Mesmas regras de summarize, mas sobre um intervalo de datas [from, to] (inclusivo, YYYY-MM-DD).
// `projectedEnd` é o saldo previsto no fim do período; `gap` < 0 indica quanto falta de saldo/renda.
export function summarizeRange(allRows, settings, from, to) {
  const all = allRows.filter((t) => t.method !== 'Vale iFood')
  const od = settings.opening_date
  const ob = Number(settings.opening_balance || 0)
  const counted = all.filter((t) => t.date >= od)

  const inRange = counted.filter((t) => t.date >= from && t.date <= to)
  const sum = (arr, f) => arr.reduce((s, t) => s + (f(t) ? Number(t.amount) : 0), 0)

  const income = sum(inRange, (t) => t.type === 'income')
  const expense = sum(inRange, (t) => t.type === 'expense')
  const paidExpense = sum(inRange, (t) => t.type === 'expense' && t.status === 'paid')
  const pendingExpense = expense - paidExpense
  const receivedIncome = sum(inRange, (t) => t.type === 'income' && t.status === 'paid')
  const planned = sum(inRange, (t) => t.type === 'expense' && t.planned)

  const { real: start, overdue } = splitPaid(counted.filter((t) => t.date < from), ob)
  const projectedEnd = start + overdue + income - expense

  return { income, expense, paidExpense, pendingExpense, receivedIncome, planned, start, overdue, projectedEnd, gap: projectedEnd, result: income - expense }
}
