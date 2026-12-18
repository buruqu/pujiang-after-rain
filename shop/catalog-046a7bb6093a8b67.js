// 选品册只负责找到柜位。入篮、结算和小票仍由漫游本身处理。
(() => {
  'use strict'
  const byId = id => document.getElementById(id)
  const items = JSON.parse(byId('goods').textContent)
  const query = byId('find')
  const groups = [
    ['全部', []],
    ['手办与盲盒', ['doll', 'window', 'blind']],
    ['徽章与挂件', ['pin', 'set', 'charm']],
    ['立牌与唱片', ['stand', 'disc']],
    ['漫画与画集', ['book', 'album', 'spine']],
    ['纸品与文具', ['memo', 'folder', 'card', 'mail', 'tape']]
  ]
  const perPage = 12
  const normal = text => text.normalize('NFKC').replace(/\s+/g, '').toLowerCase()
  const serial = index => String(index + 1).padStart(3, '0')
  const params = new URLSearchParams(location.search)
  const buttons = []
  let group = Number(params.get('g'))
  let page = Number(params.get('p'))
  if (!Number.isSafeInteger(group) || !groups[group]) group = 0
  if (!Number.isSafeInteger(page) || page < 0) page = 0
  query.value = (params.get('q') || '').slice(0, query.maxLength)

  function drawCard(item) {
    const link = byId('sample').content.firstElementChild.cloneNode(true)
    link.href = '../?at=stock-' + encodeURIComponent(item.key)
    link.setAttribute('aria-label', '去货架看' + item.label + ' · ' + item.title + '，标价 ' + item.price + ' 元')
    link.querySelector('strong').textContent = item.title
    link.querySelector('.kind').textContent = item.label
    link.querySelector('.number').textContent = serial(item.no)
    link.querySelector('.price').textContent = '¥' + item.price
    // 图版统一为 7 列 6 行，编号与 PC09 共用。仅浏览到的图版会触发加载。
    const cell = item.no % 42
    const img = link.querySelector('.swatch')
    img.style.backgroundImage = 'url("sku' + (1 + Math.floor(item.no / 42)) + '.webp")'
    img.style.setProperty('--x', cell % 7 / 6 * 100 + '%')
    img.style.setProperty('--y', Math.floor(cell / 7) / 5 * 100 + '%')
    img.style.setProperty('--scale', item.scale)
    return link
  }

  function render() {
    const word = normal(query.value), kinds = groups[group][1]
    const list = items.filter(item => (!group || kinds.includes(item.c)) &&
      normal(item.title + item.label + item.sign + serial(item.no)).includes(word))
    const pages = Math.ceil(list.length / perPage)
    page = Math.min(page, Math.max(0, pages - 1))
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === group)))
    byId('shelf').replaceChildren(...list.slice(page * perPage, (page + 1) * perPage).map(drawCard))
    byId('count').textContent = list.length + ' 款'
    byId('current').textContent = (page + 1) + ' / ' + pages
    byId('pages').hidden = pages < 2
    byId('before').disabled = !page
    byId('next').disabled = page + 1 >= pages
    byId('erase').hidden = !query.value
    byId('empty').hidden = !!list.length
    // 从街景按浏览器“返回”，或把当前筛选分享给朋友，都可还原同一页。
    const url = new URL(location.href)
    for (const [key, value] of [['g', group], ['p', page], ['q', query.value]]) {
      if (value) url.searchParams.set(key, value)
      else url.searchParams.delete(key)
    }
    if (url.href !== location.href) {
      try { history.replaceState(null, '', url) } catch {}
    }
  }

  function select(i) {
    group = i
    page = 0
    render()
  }
  groups.forEach(([name], i) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = name
    button.onclick = () => select(i)
    byId('families').append(button)
    buttons.push(button)
  })
  query.oninput = () => select(group)
  byId('erase').onclick = () => { query.value = ''; select(group); query.focus() }
  byId('reset').onclick = () => { query.value = ''; select(0); buttons[0].focus() }
  byId('before').onclick = () => { page--; render() }
  byId('next').onclick = () => { page++; render() }
  render()
})()
