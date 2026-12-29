'use client'

/**
 * Painel de Gestão — a primeira tela do grupo Pedagógico, e a página inicial do
 * super admin.
 *
 * Implementa a proposta "Nova página inicial do painel de gestão": uma visão da
 * Storm inteira antes de entrar em cada cliente. A ordem da tela é a ordem do
 * documento — primeiro os totais, depois o que ajuda a agir.
 *
 * Duas decisões que valem explicação:
 *
 * 1. Número que não existe aparece como "não medido", nunca como zero. Zero em
 *    "Diplomas" se lê como "ninguém se formou"; o certo, quando o dado falta, é
 *    dizer que ninguém mediu. O backend manda a lista `indisponivel` justamente
 *    para a tela poder ser honesta sobre isso.
 *
 * 2. Sem biblioteca de gráfico. A série de evolução é desenhada com divs e
 *    altura proporcional — o projeto não tem recharts, e trazer uma dependência
 *    de gráfico para uma barra por dia não se paga.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  GraduationCap,
  Users,
  BookOpenCheck,
  Award,
  FileText,
  MapPin,
  CalendarClock,
  Lightbulb,
  TrendingUp,
  RefreshCw,
  Loader2,
  Info,
  AlertTriangle,
} from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

interface Renovacao {
  contractId: number
  contratante: string
  tipo: string
  terminaEm: string
  diasAteOTermino: number
  janelaDeAviso: boolean
  vagasContratadas: number
  vagasUsadas: number
  adesao: number | null
  alunos: number
  alunosAtivos30d: number
  formandos: number
}

interface Gestao {
  geradoEm: string
  periodo: { de: string; ate: string }
  recorte: { tipo: string }
  alunos: { total: number; comAtividade: number; elegiveisAfinidade: number; semContrato: number }
  usuarios: { total: number }
  aulas: { total: number; curso: number; preview: number }
  diplomas: { total: number; alunos: number }
  contratos: {
    total: number
    vigentes: number
    b2b: number
    b2bVigentes: number
    b2c: number
    b2cVigentes: number
    foraDaConta: number
  }
  presenca: Array<{ ddd: string; uf: string | null; alunos: number }>
  evolucao: {
    alunosNoPeriodo: number
    aulasNoPeriodo: number
    aulasPreviewNoPeriodo: number
    serie: Array<{ dia: string; aulas: number; alunos: number }>
  }
  renovacoes: Renovacao[]
  insights: Array<{ tipo: string; titulo: string; detalhe: string; href?: string }>
  indisponivel: Array<{ item: string; motivo: string }>
}

const PERIODOS = [
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '365', label: 'Últimos 12 meses' },
]

const TIPOS = [
  { value: 'todos', label: 'Todos os contratos' },
  { value: 'b2b', label: 'Só B2B' },
  { value: 'b2c', label: 'Só B2C' },
]

const numero = new Intl.NumberFormat('pt-BR')

/**
 * Rótulo do selo de insight.
 *
 * O backend manda o valor de máquina (`comercial` / `pedagogico`, sem acento,
 * porque é chave e não texto). Renderizar o valor cru com `capitalize` punha
 * "Pedagogico" na tela — e o grupo do menu se chama "Pedagógico".
 */
const ROTULO_INSIGHT: Record<string, { rotulo: string; selo: string; icone: string; borda: string }> = {
  /*
    Cada eixo tem a sua cor da Storm, e a razão é de leitura, não de enfeite:
    os dois tipos de insight aparecem na mesma grade, lado a lado, e a cor
    deixa separar "isto é de vendas" de "isto é de aprendizagem" antes de ler.
  */
  comercial: {
    rotulo: 'Comercial',
    selo: 'border-storm-amarelo-texto/40 text-storm-amarelo-texto',
    icone: 'text-storm-amarelo-texto',
    borda: 'border-storm-amarelo-texto/30',
  },
  pedagogico: {
    rotulo: 'Pedagógico',
    selo: 'border-storm-magenta-texto/40 text-storm-magenta-texto',
    icone: 'text-storm-magenta-texto',
    borda: 'border-storm-magenta-texto/30',
  },
}

function diaISO(offsetDias: number): string {
  const d = new Date()
  d.setDate(d.getDate() - offsetDias)
  return d.toISOString().slice(0, 10)
}

function dataCurta(iso: string): string {
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

/** Um indicador do bloco "O que aparece primeiro". */
function Indicador({
  icone: Icone,
  titulo,
  valor,
  detalhe,
}: {
  icone: React.ComponentType<{ className?: string }>
  titulo: string
  valor: string
  detalhe?: React.ReactNode
}) {
  return (
    // O filete ciano do topo mora em `.cartao-numero`, no globals.css.
    <Card className="cartao-numero">
      <CardHeader className="pb-2">
        <CardDescription className="flex items-center gap-2">
          <Icone className="cartao-numero-icone h-4 w-4 shrink-0" />
          <span>{titulo}</span>
        </CardDescription>
        {/* tabular-nums para os números não "dançarem" ao atualizar. */}
        <CardTitle className="text-3xl tabular-nums">{valor}</CardTitle>
      </CardHeader>
      {detalhe && (
        <CardContent className="pt-0 text-xs leading-relaxed text-muted-foreground">
          {detalhe}
        </CardContent>
      )}
    </Card>
  )
}

export default function PainelGestaoPage() {
  const router = useRouter()
  const [dados, setDados] = useState<Gestao | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [dias, setDias] = useState('30')
  const [tipo, setTipo] = useState('todos')

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro('')
    try {
      const { data } = await api.get<Gestao>('/api/pedagogico/gestao', {
        /*
          `dias - 1` e não `dias`: o backend trata `ate` como inclusivo, então
          "últimos 30 dias" com `de = hoje - 30` devolveria 31 dias contando as
          duas pontas. Hoje conta como um dos 30.
        */
        params: { de: diaISO(parseInt(dias, 10) - 1), ate: diaISO(0), tipo },
      })
      setDados(data)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      setErro(msg ?? 'Não foi possível carregar o painel.')
    } finally {
      setCarregando(false)
    }
  }, [dias, tipo])

  useEffect(() => {
    carregar()
  }, [carregar])

  const maiorDia = dados?.evolucao.serie.reduce((m, p) => Math.max(m, p.aulas), 0) ?? 0
  // 12 UFs cobrem a cauda longa sem virar uma lista de 40 linhas no celular.
  const presencaTop = (dados?.presenca ?? []).slice(0, 12)
  const totalPresenca = (dados?.presenca ?? []).reduce((s, p) => s + p.alunos, 0)

  return (
    <div className="space-y-6">
      {/* ── Cabeçalho e recortes ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Painel de Gestão</h1>
          <p className="text-sm text-muted-foreground">
            A Storm inteira antes de entrar em cada cliente.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={carregar} disabled={carregando}>
          {carregando ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          <span className="ml-2 hidden sm:inline">Atualizar</span>
          <span className="sr-only sm:hidden">Atualizar</span>
        </Button>
      </div>

      {/*
        Os dois recortes empilham no celular e ficam lado a lado a partir de 640px.
        `min-w-0` nos filhos: sem ele o Select não encolhe e estoura a linha.
      */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <Select value={dias} onValueChange={setDias}>
            <SelectTrigger aria-label="Período" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODOS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 flex-1">
          <Select value={tipo} onValueChange={setTipo}>
            <SelectTrigger aria-label="Tipo de contrato" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIPOS.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {erro && (
        <Card className="border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950">
          <CardContent className="flex items-start gap-2 p-4 text-sm text-red-600 dark:text-red-400">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{erro}</span>
          </CardContent>
        </Card>
      )}

      {carregando && !dados && (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      )}

      {dados && (
        <>
          {/* ───────── O que aparece primeiro ───────── */}
          <section className="space-y-3">
            <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              O que aparece primeiro
            </h2>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Indicador
                icone={GraduationCap}
                titulo="Total de alunos"
                valor={numero.format(dados.alunos.total + dados.alunos.elegiveisAfinidade)}
                detalhe={
                  <>
                    {numero.format(dados.alunos.total)} com cadastro
                    {dados.alunos.elegiveisAfinidade > 0 && (
                      <> + {numero.format(dados.alunos.elegiveisAfinidade)} elegíveis de afinidade que ainda não entraram</>
                    )}
                    . Vaga contratada sem pessoa vinculada não entra na conta.
                    {/*
                      A composição é o ponto: a maior parte da base não está em
                      contrato de cliente nenhum. Sem isto à vista, o número
                      grande sugere carteira — e não é isso que ele mede.
                    */}
                    {dados.alunos.semContrato > 0 && (
                      <span className="mt-1 block">
                        Desses, {numero.format(dados.alunos.semContrato)} (
                        {Math.round((dados.alunos.semContrato / dados.alunos.total) * 100)}%) estão
                        fora de contrato de cliente — usaram o bot sem vaga comprada.
                      </span>
                    )}
                  </>
                }
              />

              <Indicador
                icone={Users}
                titulo="Total de usuários"
                valor={numero.format(dados.usuarios.total)}
                detalhe={
                  <>
                    Pessoas que concluíram ao menos uma aula em toda a história, preview
                    incluído. {numero.format(dados.alunos.comAtividade)} alunos chegaram a
                    interagir com o bot.
                  </>
                }
              />

              <Indicador
                icone={BookOpenCheck}
                titulo="Total de aulas feitas"
                valor={numero.format(dados.aulas.total)}
                detalhe={
                  <>
                    {numero.format(dados.aulas.curso)} no curso e{' '}
                    {numero.format(dados.aulas.preview)} no preview.
                  </>
                }
              />

              <Indicador
                icone={Award}
                titulo="Diplomas entregues"
                valor={numero.format(dados.diplomas.total)}
                detalhe={
                  <>
                    {numero.format(dados.diplomas.alunos)} formando(s). O áudio de
                    encerramento ainda não é registrado — veja o rodapé.
                  </>
                }
              />

              <Indicador
                icone={FileText}
                titulo={
                  tipo === 'b2b' ? 'Contratos B2B'
                  : tipo === 'b2c' ? 'Contratos B2C'
                  : 'Contratos'
                }
                valor={`${numero.format(dados.contratos.vigentes)} / ${numero.format(dados.contratos.total)}`}
                detalhe={
                  <>
                    Vigentes sobre o total
                    {tipo === 'todos' ? (
                      <>
                        . B2B: {numero.format(dados.contratos.b2bVigentes)} de{' '}
                        {numero.format(dados.contratos.b2b)}. B2C:{' '}
                        {numero.format(dados.contratos.b2cVigentes)} de{' '}
                        {numero.format(dados.contratos.b2c)}.
                      </>
                    ) : (
                      <>
                        {' '}no recorte. A base inteira tem{' '}
                        {numero.format(dados.contratos.b2bVigentes + dados.contratos.b2cVigentes)} de{' '}
                        {numero.format(dados.contratos.b2b + dados.contratos.b2c)}.
                      </>
                    )}
                    {/*
                      Dizer a fonte não é preciosismo: a tela de Administração →
                      Contratos mostra 43 e esta mostra 84, e quem vê as duas
                      conclui que uma está errada. Não está — são tabelas
                      diferentes. Aqui é o contrato que opera; lá é o que foi
                      cadastrado no dashboard.
                    */}
                    <span className="mt-1 block">
                      Conta o contrato que opera no StormBot, não o cadastro da tela de
                      Contratos — que tem menos linhas, porque nem todo contrato ativo chegou
                      a ser cadastrado lá.
                      {dados.contratos.foraDaConta > 0 && (
                        <>
                          {' '}
                          {numero.format(dados.contratos.foraDaConta)} linhas ficaram de fora
                          por não serem contrato de cliente: baldes internos (Storm Education,
                          Bolsistas, Turmas, Influencers) e testes.
                        </>
                      )}
                    </span>
                  </>
                }
              />

              <Indicador
                icone={TrendingUp}
                titulo={`Aulas de ${dataCurta(dados.periodo.de)} a ${dataCurta(dados.periodo.ate)}`}
                valor={numero.format(dados.evolucao.aulasNoPeriodo)}
                detalhe={
                  <>
                    {numero.format(dados.evolucao.alunosNoPeriodo)} aluno(s) estudaram no
                    período, {numero.format(dados.evolucao.aulasPreviewNoPeriodo)} das aulas
                    no preview.
                  </>
                }
              />
            </div>
          </section>

          {/* ───────── O que ajuda a agir ───────── */}
          <section className="space-y-3">
            <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              O que ajuda a agir
            </h2>

            {/*
              Insights só aparecem quando há sinal. A proposta é explícita nisso, e
              um painel que inventa insight todo dia ensina o gestor a pular a seção.
            */}
            {dados.insights.length > 0 && (
              <div className="grid gap-4 lg:grid-cols-2">
                {dados.insights.map((i, idx) => {
                  const eixo = ROTULO_INSIGHT[i.tipo]
                  return (
                  <Card key={idx} className={cn(eixo?.borda)}>
                    <CardHeader className="pb-2">
                      <CardDescription className="flex items-center gap-2">
                        <Lightbulb className={cn('h-4 w-4 shrink-0', eixo?.icone)} />
                        <Badge variant="outline" className={cn(eixo?.selo)}>
                          {eixo?.rotulo ?? i.tipo}
                        </Badge>
                      </CardDescription>
                      <CardTitle className="text-base leading-snug">{i.titulo}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-0">
                      <p className="text-sm text-muted-foreground">{i.detalhe}</p>
                      {i.href && (
                        <Button variant="outline" size="sm" onClick={() => router.push(i.href!)}>
                          Ver os dados
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                  )
                })}
              </div>
            )}

            {/* ── Fila de renovações ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarClock className="h-4 w-4" />
                  Fila de renovações
                </CardTitle>
                <CardDescription>
                  Ordenada pela próxima data de agir. &ldquo;Avisar&rdquo; marca os 60 dias
                  finais — o contrato não tem campo de prazo de aviso, então essa janela é
                  convenção desta tela, não cláusula. Vagas contratadas não são valor
                  recebido.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {dados.renovacoes.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Nenhum contrato vigente neste recorte.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Contratante</TableHead>
                        <TableHead className="whitespace-nowrap">Termina em</TableHead>
                        <TableHead className="whitespace-nowrap">Adesão</TableHead>
                        <TableHead className="whitespace-nowrap">Uso recente</TableHead>
                        <TableHead className="whitespace-nowrap">Formandos</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dados.renovacoes.map((r) => (
                        <TableRow key={r.contractId}>
                          <TableCell>
                            <p className="font-medium">{r.contratante}</p>
                            <p className="text-xs uppercase text-muted-foreground tabular-nums">
                              #{r.contractId} · {r.tipo}
                            </p>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm tabular-nums">
                            {dataCurta(r.terminaEm)}
                            <br />
                            {r.janelaDeAviso ? (
                              <Badge
                                variant="outline"
                                className="mt-1 gap-1 bg-storm-amarelo/20 text-storm-amarelo-texto"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                avisar · {r.diasAteOTermino}d
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                em {numero.format(r.diasAteOTermino)} dias
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm tabular-nums">
                            {r.adesao === null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <>
                                {r.adesao}%
                                <br />
                                <span className="text-xs text-muted-foreground">
                                  {r.vagasUsadas}/{r.vagasContratadas} vagas
                                </span>
                              </>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm tabular-nums">
                            {r.alunosAtivos30d}
                            <br />
                            <span className="text-xs text-muted-foreground">
                              de {r.alunos} aluno(s)
                            </span>
                          </TableCell>
                          <TableCell className="text-sm tabular-nums">{r.formandos}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* ── Evolução e alcance ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="h-4 w-4" />
                  Evolução e alcance
                </CardTitle>
                <CardDescription>
                  Aulas concluídas por dia, de {dataCurta(dados.periodo.de)} a{' '}
                  {dataCurta(dados.periodo.ate)}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {dados.evolucao.serie.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Nenhuma aula concluída no período.
                  </p>
                ) : (
                  /*
                    Rola na horizontal no celular em vez de espremer 90 barras em
                    360px — barra de 2px não comunica nada. `min-w-[2px]` garante que
                    um dia com 1 aula ainda seja visível.
                  */
                  <div className="overflow-x-auto">
                    {/*
                      SEM `items-end` aqui — e isso é a diferença entre o gráfico
                      funcionar e não funcionar.

                      `items-end` (align-items: flex-end) faz cada coluna ter a
                      altura do próprio conteúdo em vez de esticar até os 160px do
                      `h-40`. Com o pai de altura automática, o `height: X%` da barra
                      não tem contra o que resolver, vira `auto`, e toda barra cai no
                      `min-h-[2px]` — 28 tracinhos idênticos no rodapé de um retângulo
                      vazio. Quem ancora a barra embaixo é o `justify-end` da coluna,
                      não o alinhamento da linha.
                    */}
                    <div className="flex h-40 min-w-full gap-[2px]">
                      {dados.evolucao.serie.map((p) => (
                        <div
                          key={p.dia}
                          className="group relative flex min-w-[6px] flex-1 flex-col justify-end"
                          title={`${dataCurta(p.dia)} — ${p.aulas} aula(s), ${p.alunos} aluno(s)`}
                        >
                          <div
                            className="min-h-[2px] w-full rounded-t bg-storm-ciano-texto transition-colors group-hover:bg-storm-ciano"
                            style={{
                              height: `${maiorDia > 0 ? (p.aulas / maiorDia) * 100 : 0}%`,
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* ── Presença no Brasil ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <MapPin className="h-4 w-4" />
                  Presença no Brasil
                </CardTitle>
                <CardDescription>
                  Concentração por DDD — aproximação declarada: o DDD é do chip, não da
                  cidade onde a pessoa mora.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {presencaTop.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Sem telefone no formato brasileiro neste recorte.
                  </p>
                ) : (
                  presencaTop.map((p) => (
                    <div key={p.ddd} className="flex items-center gap-3">
                      <span className="w-16 shrink-0 text-xs tabular-nums text-muted-foreground">
                        {p.ddd}
                        {p.uf ? ` ${p.uf}` : ''}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-storm-ciano-texto"
                          style={{
                            width: `${presencaTop[0].alunos > 0 ? (p.alunos / presencaTop[0].alunos) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="w-14 shrink-0 text-right text-xs tabular-nums">
                        {numero.format(p.alunos)}
                      </span>
                    </div>
                  ))
                )}
                {dados.presenca.length > presencaTop.length && (
                  <p className="pt-1 text-xs text-muted-foreground">
                    + {dados.presenca.length - presencaTop.length} outros DDDs, somando{' '}
                    {numero.format(
                      totalPresenca - presencaTop.reduce((s, p) => s + p.alunos, 0)
                    )}{' '}
                    aluno(s).
                  </p>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ───────── O que ainda não medimos ───────── */}
          <Card className="bg-muted/40">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Info className="h-4 w-4" />
                O que esta tela ainda não mede
              </CardTitle>
              <CardDescription>
                Itens da proposta que o dado replicado não responde. Estão aqui em vez de
                aparecerem como zero.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3 text-sm">
                {dados.indisponivel.map((x) => (
                  <div key={x.item}>
                    <dt className="font-medium">{x.item}</dt>
                    <dd className="text-muted-foreground">{x.motivo}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <p className="text-center text-xs text-muted-foreground">
            Atualizado em{' '}
            {new Intl.DateTimeFormat('pt-BR', {
              dateStyle: 'short',
              timeStyle: 'short',
              timeZone: 'America/Sao_Paulo',
            }).format(new Date(dados.geradoEm))}
          </p>
        </>
      )}
    </div>
  )
}
