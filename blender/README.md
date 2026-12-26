# Personagens 3D

Tudo é gerado por script (Blender 5.3 com a extensão MPFB e os assets CC0/CC-BY dela).

| Ocasião | Personagem | Móvel | Fundo |
|---|---|---|---|
| Lanchonete | `leo/` (Leo) | `leo/balcao.py` | foto do cenário |
| Entrevista | Daniel | `mesa-entrevista` | `fundo-entrevista` |
| Trabalho: vendas, TI, comercial, financeiro, operações | Ryan | `mesa-vendas` | `fundo-vendas` |
| Trabalho: marketing, RH, atendimento | Emma | `mesa-marketing` | `fundo-marketing` |
| Bar | Frank | `balcao-bar` | `fundo-bar` |

## Refazer ou criar um personagem (pasta `personagens/`)

```bash
blender -b --python criar.py -- frank frank.blend previa.png        # corpo, rosto, roupa (fichas.py), barba e coque (pelos.py), cabelo em mechas, camisa aberta e joias (visual.py)
blender -b frank.blend --python exportar.py -- frank frank.glb g.png # gestos (poses.py) e recorte para a web
blender -b --python moveis.py -- bar previa.png balcao-bar.glb      # móvel com a luz gravada
blender -b --python ambientes.py -- bar fundo-bar.png               # fundo (converter para webp)
node ../otimizar.mjs frank.glb ../../apps/web/public/avatars/frank.glb
```

`exportar.py` imprime `MESA`, a altura do tampo: ela precisa ser a mesma em `moveis.py`.
`otimizar.mjs` reduz os arquivos a cerca de 40% (o app já lê o formato meshopt).

No app, cada personagem é uma linha em `apps/web/src/features/avatar/cast.ts`. As fotos
`*-foto.webp` e `*-rosto.webp` saem da página de teste `/teste-leo?quem=frank` (só em desenvolvimento).
