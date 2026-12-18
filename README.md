# 🧹 Tidy House — Organizar Jogo 3D

Um clone jogável no navegador do jogo *Tidy House* (Shycheese), feito em HTML/CSS/JS puro, sem dependências nem build.

## Como jogar
- A mesa está bagunçada, com itens **empilhados**. Para pegar um item de baixo, primeiro remova o que está em cima.
- Toque num item que combine com uma **categoria-alvo** (ex: camisas, telefones, salgadinhos) mostrada no topo. Ele voa para a caixa e a contagem aumenta.
- Itens que **não são alvo** vão para o **armazenamento temporário** (5 espaços) embaixo.
- Se o armazenamento encher e não houver mais itens-alvo acessíveis → fim de jogo.
- Complete todas as categorias para **organizar o quarto** e avançar de fase.

## Recursos
- ✋ Controles de toque/clique (funciona em celular e desktop)
- 💡 Dica automática (itens acendem se você ficar parado) + botão **Dica**
- ↩️ **Desfazer** última jogada
- 🔄 Reiniciar fase
- 🔊 Efeitos sonoros (botão de mudo)
- ⏱️ Cronômetro e tela de vitória com estrelas
- 🎲 5 fases prontas + fases infinitas geradas com dificuldade crescente
- ✅ Gerador de fases **garantidamente solucionável** (validado por um solver interno)

## Estrutura
| Arquivo | Descrição |
|---------|-----------|
| `index.html` | Página principal |
| `style.css`  | Estilo (visual aconchegante, mesa 3D) |
| `core.js`    | Lógica pura: catálogo de itens, geração de fases e verificador de solvibilidade |
| `ui.js`      | Interface, renderização, animações e controle do jogo |

## Rodar localmente
Basta abrir `index.html` no navegador. Para testar em um servidor:

```bash
python3 -m http.server 8000
# acesse http://localhost:8000
```

## Publicar no GitHub Pages
1. Faça push desta pasta para um repositório GitHub.
2. Em **Settings → Pages**, escolha a branch `main` (ou `master`) e a pasta `/ (root)`.
3. O jogo estará disponível em `https://<usuario>.github.io/<repo>/`.

---
Feito como reprodução fiel da mecânica do app original, para fins de estudo/demonstração.
