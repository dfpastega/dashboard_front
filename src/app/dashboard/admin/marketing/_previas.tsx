'use client'

/** Prévias das peças. */
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { Phone, validate, type Message, type ThemeName } from '@/lib/whatsapp-engine'
import { BASE, urlArte, type ConteudoBlog, type ConteudoEmail } from './_lib'

const LINK_WEB = /^https?:\/\//

/** **Negrito**, *itálico* e [links](https://...), como nós do React: nada de HTML injetado. */
function emLinha(texto: string): ReactNode[] {
  return texto.split(/(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|\*[^*]+\*)/g).map((parte, i) => {
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(parte)
    if (link && LINK_WEB.test(link[2])) {
      return (
        <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
          {link[1]}
        </a>
      )
    }
    if (/^\*\*[^*]+\*\*$/.test(parte)) return <strong key={i}>{emLinha(parte.slice(2, -2))}</strong>
    if (/^\*[^*]+\*$/.test(parte)) return <em key={i}>{parte.slice(1, -1)}</em>
    return <Fragment key={i}>{parte}</Fragment>
  })
}

function Blocos({ texto }: { texto: string }) {
  return texto.trim().split(/\n{2,}/).map((bloco, i) => {
    if (bloco.startsWith('## ')) return <h3 key={i} className="pt-3 text-lg font-bold">{emLinha(bloco.slice(3))}</h3>
    const linhas = bloco.split('\n')
    if (linhas.every((l) => l.startsWith('- '))) {
      return (
        <ul key={i} className="list-disc space-y-1 pl-5">
          {linhas.map((l, j) => <li key={j}>{emLinha(l.slice(2))}</li>)}
        </ul>
      )
    }
    return <p key={i} className="whitespace-pre-line">{emLinha(bloco)}</p>
  })
}

export function ImagemArte({ id, alt, className }: { id: string; alt: string; className?: string }) {
  // Imagem protegida por sessão: o otimizador do Next não tem o cookie para buscá-la.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={urlArte(id)} alt={alt} className={className} />
}

/** Alterna entre duas formas de ver a mesma prévia. */
function Alternar<T extends string>({ rotulo, opcoes, valor, onMudar }: {
  rotulo: string
  opcoes: [T, string][]
  valor: T
  onMudar: (v: T) => void
}) {
  return (
    <div role="group" aria-label={rotulo} className="flex gap-2">
      {opcoes.map(([v, nome]) => (
        <Button key={v} type="button" size="sm" variant={v === valor ? 'secondary' : 'ghost'} aria-pressed={v === valor} onClick={() => onMudar(v)}>
          {nome}
        </Button>
      ))}
    </div>
  )
}

const LADO_ARTE = 1080

export function PreviaWhatsapp({ texto, arteId, parceiro, visivel }: {
  texto: string
  arteId: string | null
  parceiro: string
  visivel: boolean
}) {
  const [tema, setTema] = useState<ThemeName>('dark')
  const rolagem = useRef<HTMLDivElement>(null)
  const mensagens = useMemo<Message[]>(() => [
    { id: 'data', type: 'date', label: 'Hoje' },
    arteId
      ? {
          id: `arte-${arteId}`, type: 'image', from: 'in', time: '09:41', caption: texto,
          image: { src: urlArte(arteId), width: LADO_ARTE, height: LADO_ARTE },
        }
      : { id: 'texto', type: 'text', from: 'in', time: '09:41', text: texto },
  ], [texto, arteId])
  const avisos = validate(mensagens)

  // O motor abre a conversa no fim, como o WhatsApp; aqui interessa ver a arte primeiro.
  // Com a aba escondida não há o que rolar, por isso repete quando ela aparece.
  useEffect(() => {
    if (!visivel) return
    // Dois quadros: no primeiro, o motor mede a tela e rola para o fim.
    let quadro = requestAnimationFrame(() => {
      quadro = requestAnimationFrame(() => rolagem.current?.scrollTo({ top: 0 }))
    })
    return () => cancelAnimationFrame(quadro)
  }, [visivel, arteId])

  return (
    <div className="space-y-3">
      <Alternar rotulo="Tema do WhatsApp" opcoes={[['dark', 'Escuro'], ['light', 'Claro']]} valor={tema} onMudar={setTema} />
      {!arteId && <p className="text-sm text-muted-foreground">Escolha uma arte na aba Arte para ver a mensagem completa.</p>}
      {avisos.map((a) => <p key={a.message} className="text-sm text-destructive">{a.message}</p>)}
      <div className="w-fit overflow-hidden rounded-[55px] border-[10px] border-black max-sm:[zoom:0.78]">
        <Phone contact={{ name: parceiro }} messages={mensagens} theme={tema} scrollRef={rolagem} clock="9:41" />
      </div>
      <p className="max-w-[420px] text-sm text-muted-foreground">
        Role dentro do celular para ler até o fim. O WhatsApp pode esconder parte de textos longos atrás de &ldquo;Ler mais&rdquo;.
      </p>
    </div>
  )
}

export function PreviaEmail({ email, arteId, campanhaId }: {
  email: ConteudoEmail
  arteId: string | null
  campanhaId: string
}) {
  const [html, setHtml] = useState<string | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [largura, setLargura] = useState<'computador' | 'celular'>('computador')
  const [altura, setAltura] = useState(900)
  const quadro = useRef<HTMLIFrameElement>(null)

  // O servidor monta o HTML: a prévia usa o mesmo template do e-mail de verdade.
  useEffect(() => {
    const cancelar = new AbortController()
    const espera = setTimeout(() => {
      api.post<{ html: string }>(`${BASE}/campaigns/${campanhaId}/email-preview`,
        { artId: arteId, content: email }, { signal: cancelar.signal })
        .then(({ data }) => { setHtml(data.html); setFalhou(false) })
        .catch(() => { if (!cancelar.signal.aborted) setFalhou(true) })
    }, 400)
    return () => { clearTimeout(espera); cancelar.abort() }
  }, [email, arteId, campanhaId])

  // A altura muda com o texto, a imagem, a largura e a aba: observar o quadro cobre tudo.
  const medir = () => {
    const corpo = quadro.current?.contentDocument?.body
    if (corpo?.scrollHeight) setAltura(corpo.scrollHeight)
  }
  useEffect(() => {
    if (!quadro.current) return
    const observador = new ResizeObserver(medir)
    observador.observe(quadro.current)
    return () => observador.disconnect()
  }, [html === null]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-3">
      <Alternar rotulo="Largura da prévia" opcoes={[['computador', 'Computador'], ['celular', 'Celular']]} valor={largura} onMudar={setLargura} />
      {!arteId && <p className="text-sm text-muted-foreground">Escolha uma arte na aba Arte para ver a imagem do topo.</p>}
      {falhou && <p className="text-sm text-destructive">A prévia não carregou. O texto à esquerda continua aqui.</p>}
      <div className="overflow-hidden rounded-lg border bg-white text-black" style={{ maxWidth: largura === 'celular' ? 390 : undefined }}>
        <div className="border-b px-4 py-3 text-sm">
          <p className="font-semibold">{email.subject}</p>
          <p className="truncate text-neutral-600">{email.preheader}</p>
        </div>
        {html === null
          ? <Loader2 className="m-6 h-5 w-5 animate-spin" aria-label="Carregando" />
          // Sem allow-scripts: nada do conteúdo executa. A mesma origem serve para medir a
          // altura e para as imagens levarem a sessão do painel.
          : <iframe ref={quadro} title="Prévia do e-mail" sandbox="allow-same-origin" srcDoc={html} onLoad={medir} className="block w-full" style={{ height: altura }} />}
      </div>
    </div>
  )
}

export function PreviaBlog({ blog }: { blog: ConteudoBlog }) {
  return (
    <article className="space-y-3 rounded-lg border bg-white px-6 py-6 text-[15px] leading-relaxed text-black">
      <h2 className="text-2xl font-bold leading-tight">{blog.title}</h2>
      {blog.subtitle && <p className="text-neutral-600">{blog.subtitle}</p>}
      <Blocos texto={blog.body} />
    </article>
  )
}
