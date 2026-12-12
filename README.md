# Портфолио Татьяны Андрияновой

Сайт: https://tatyana-andriyanova.ru/

Новая версия главной с интерактивными карточками, кейсом Яндекс Недвижимости, анимациями, подписью карт таро и копированием почты. Существующие кейсы AI-флориста и дизайн-концептов сохранены по прежним адресам.

## Редактирование и проверка

Главная собирается из `index.template.html`, `cases.html` и `case-expert.fragment.html`. После изменения HTML, CSS или JS:

```sh
python3 build.py
python3 -m http.server 8767 --bind 127.0.0.1
```

Предпросмотр: http://127.0.0.1:8767/

В сборке используются локальные изображения, шрифты и видео из `assets/`. Временные видео, исходники записи прототипа и файлы предпросмотра в публикацию не входят. Сборка добавляет версии стилей и основных скриптов для обновления браузерного кэша.

Публикация выполняется существующим GitHub Pages workflow при изменении `main`. Пользовательский домен задан в `CNAME`.

## Архив

Предыдущая опубликованная версия сохранена в ветке `codex/archive-portfolio-v1-2026-12-12` на коммите `45c608ac711e0c8d241b93111cfab5b25be3e68a`. Ветка не публикуется на GitHub Pages, ссылок на старую главную на сайте нет. Для восстановления можно перенести нужные файлы из архивной ветки новым коммитом, без переписывания истории.

Mobile: Figma hero 8:35538, unfinished cases hidden up to 600px. Expert case media opens in a fullscreen dialog with zoom and video controls; closing restores the case position. AI-florist shows a mobile placeholder and retains its desktop content. Concepts are unchanged. Run python3 build.py after editing homepage sources to refresh asset hashes.

Follow-up mobile fixes: hero has no viewport minimum height; cards sit 72px below CTA. Sticky mobile header follows Figma 38:8734 with a short contact label and capitalized resume label. Research images open at 300%, horizontally centred, with native pan/scroll. Video has no native/custom controls, keeps its native aspect ratio in the enlarged viewer, and has rounded clipping on both wrapper and video layers. Inline video playback remains scoped to visible active case content.

Final mobile refinement: compact header has 8px padding above/below/right of the contact button. Enlarged video preserves the original 1:1 file ratio with contain (no crop or rotation); at393px it is361px wide versus329px inline. Controls remain disabled and corners rounded.
