export const DEFAULT_INSURANCES = [
  'HapVida',
  'Vitallis',
  'Goldencross',
  'Vale',
  'Amil',
  'Unimed',
  'Bradesco',
  'Ipsm',
  'Ipsemg',
  'Geap',
  'Libertas',
  'UsiSaude',
  'Cemig',
  'Saúde caixa',
  'Postal Saúde',
  'Copass',
  'Petrobras',
  'Particular',
  'Sul América',
] as const;

export const WEEKDAY_OPTIONS = [
  { value: 0, short: 'Dom', label: 'Domingo' },
  { value: 1, short: 'Seg', label: 'Segunda-feira' },
  { value: 2, short: 'Ter', label: 'Terça-feira' },
  { value: 3, short: 'Qua', label: 'Quarta-feira' },
  { value: 4, short: 'Qui', label: 'Quinta-feira' },
  { value: 5, short: 'Sex', label: 'Sexta-feira' },
  { value: 6, short: 'Sáb', label: 'Sábado' },
] as const;

export const ALL_WEEKDAYS: number[] = [0, 1, 2, 3, 4, 5, 6];
