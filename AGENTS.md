# MageSuite_ProductNavigation

## Overview

- Module: `MageSuite_ProductNavigation`
- Namespace: `MageSuite\ProductNavigation` (no PHP classes; layout, templates and JS only)
- Package: `creativestyle/magesuite-product-navigation`
- GitLab repo: `magesuite/product-navigation`
- Project: reusable MageSuite module
- Depends on:
  - `Magento_Catalog`: the `catalog_category_view` / `catalog_product_view` handles
  - `Magento_CatalogSearch` (not declared): the `catalogsearch_result_index` handle
  - theme-creativeshop (not declared): the `.cs-product-tile__name-link` and `.cs-breadcrumbs__link` markup the JS reads, plus the SCSS and the PDP entry in `src/components/product-navigation/`

## Summary

Adds "previous product / next product" and "back to category / back to results" links on the product detail page, driven entirely by JavaScript and `localStorage`. On category and search result pages it stores the list of product URLs shown in the tiles; on the PDP it finds the current product in that list, enables the matching links, and fetches the next listing page in the background when the current product is the last or second-to-last one.

## Features

### 1. Links collector on listings

- Entry: `view/frontend/layout/catalog_category_view.xml` and `catalogsearch_result_index.xml`, block `product.nav.collector` in `before.body.end`, template `links-collector.phtml` → `view/frontend/web/js/links-collector.js` bound to `.products.list`
- Logic:
  - collects `href` of every `.cs-product-tile__name-link` and saves `{url: <listing URL>, products: [...]}` to `localStorage['mgs-product-navigation']`
  - each listing page view overwrites the stored list; only the last visited listing counts
- Gotchas:
  - the selector and the storage key are duplicated in `product-navigation.js`; changing tile markup in the theme breaks both silently

### 2. PDP navigation bar (HAAR-5301, FZ-975, TT-879)

- Entry: `view/frontend/layout/catalog_product_view.xml`, block `product.nav.bar` (template `navbar.phtml`) in container `product.nav.container` at the top of `main`; widget `view/frontend/web/js/product-navigation.js` (`magesuite.productNavigation`)
- Config: layout arguments only: four labels and `widget_options.showNavigation` (default `true`; `false` shows only the back link)
- Logic:
  - product position is matched on the last path segment of the URL plus the `#` fragment, then on the path segment alone (FZ-975, HAAR-5301: configurable variants share a path and differ only in the fragment)
  - with a previous product: "Previous" link; without one: back link to the stored listing URL, or to the last breadcrumb when the product is not in the list; a URL containing `catalogsearch` activates "Back to results" instead of "Back to category"
  - when one or zero products follow, fetches the listing with `p=<page+1>`, extracts tile links with a regexp on the HTML, appends them to storage and enables "Next"
  - "Next" URL is prefetched on `window.load` and on the first `mouseover`/`touchstart`; a `hashchange` to another collected product reloads the page
- Gotchas:
  - links are rendered with `href="#"` and only become active by the `cs-product-navigation__list-item--active` class added by JS; the theme hides inactive items
  - the next-page regexp expects `<a href="..." class="cs-product-tile__name-link` with `href` first; reordering the tile link attributes breaks the background fetch
  - `navbar.phtml` outputs labels without escaping and builds JSON with `json_encode()`

## Known inaccuracies

- Commit `7f79c0b` cites MGS-4342, which is an unrelated topbar ticket in Jira
- HAAR-2464 (store-view switch support, commit `f193f1e`) is marked "Dropped" in Jira although the commit was merged

## Tests

- None. Behaviour is JS only and was checked manually
