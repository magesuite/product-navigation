define(['jquery', 'jquery-ui-modules/widget'], function($) {
    'use strict';

    $.widget('magesuite.productNavigation', {
        options: {
            breadcrumbLinkSelector: '.cs-breadcrumbs__link',
            categoryLinkSelector: '.cs-product-navigation__link--category',
            searchLinkSelector: '.cs-product-navigation__link--search',
            prevLinkSelector: '.cs-product-navigation__link--prev',
            nextLinkSelector: '.cs-product-navigation__link--next',
            activeListElClass: 'cs-product-navigation__list-item--active',
            readyClass: 'cs-product-navigation--initialized',
            showNavigation: true,
            storageKey: 'mgs-product-navigation',
            productLinkRegexp: /<a href="([^"]+)" class="cs-product-tile__name-link/g,
        },

        _create: function() {
            var showNavigation = this.options.showNavigation,
                categoryInfo,
                previousProducts,
                nextProducts,
                backUrl;

            this._currentUrl = window.location.href;

            categoryInfo = this._getCategoryInfo(this._currentUrl);
            this._collectedProducts = categoryInfo.parsed ? categoryInfo.parsed.products : [];
            previousProducts = this._getPreviousProducts(categoryInfo.parsed, categoryInfo.productPosition);
            nextProducts = this._getNextProducts(categoryInfo.parsed, categoryInfo.productPosition);

            if (showNavigation && previousProducts.length) {
                this._enablePrevious(previousProducts.pop());
            } else {
                backUrl = this._getBackUrl(
                    categoryInfo.parsed,
                    previousProducts,
                    nextProducts
                );

                if (backUrl !== undefined) {
                    this._enableBack(backUrl);
                }
            }

            if (showNavigation && nextProducts.length) {
                this._enableNext(nextProducts.shift());
            }

            this._watchFragmentNavigation();
            this._makeReady();
        },

        _normalizeUrl: function (url) {
            const [address, ...fragment] = url.split('#');

            const pathname =
                address
                    .split('?')[0]
                    .replace(/\/$/, '')
                    .split('/')
                    .filter(Boolean)
                    .pop() || '';

            return fragment.length ? pathname + '#' + fragment.join('#') : pathname;
        },

        _getPathname: function (url) {
            return this._normalizeUrl(url).split('#')[0];
        },

        _findProductPosition: function (products, currentUrl) {
            const currentProductUrl = this._normalizeUrl(currentUrl);

            const position = products.findIndex(
                productUrl => this._normalizeUrl(productUrl) === currentProductUrl
            );

            if (position !== -1) {
                return position;
            }

            const currentProductPathname = this._getPathname(currentUrl);

            return products.findIndex(
                productUrl => this._getPathname(productUrl) === currentProductPathname
            );
        },

        _getCategoryInfo: function(currentUrl) {
            var stringified,
                parsed,
                empty = { url: '', products: [] },
                productPosition;

            try {
                stringified = localStorage.getItem(this.options.storageKey);
                parsed = stringified ? JSON.parse(stringified) : empty;

                productPosition = this._findProductPosition(parsed.products, currentUrl);

                if (productPosition !== -1) {
                    return { parsed, productPosition };
                }
            } catch (error) {
                /* Access to localStorage or JSON parsing error. */
            }

            return empty;
        },

        _getPreviousProducts: function(parsed, position) {
            if (!parsed || !parsed.products) {
                return [];
            }

            var products = parsed.products;

            return products.slice(0, Math.max(position, 0));
        },

        _getNextProducts: function(parsed, position) {
            if (!parsed || !parsed.products) {
                return [];
            }

            var products = parsed.products,
                categoryHasProduct = position !== -1,
                nextProducts = categoryHasProduct
                    ? products.slice(position + 1)
                    : [];

            if (categoryHasProduct && nextProducts.length <= 1) {
                this._fetchNextProducts(parsed);
            }

            return nextProducts;
        },

        _fetchNextProducts: function(categoryInfo) {
            var categoryUrl = categoryInfo.url,
                nextPageUrl = categoryUrl,
                currentPageMatch;

            currentPageMatch = nextPageUrl.match(/[\?&]p=([0-9]+)/);
            if (currentPageMatch) {
                nextPageUrl = nextPageUrl.replace(
                    /([\?&])p=[0-9]+/,
                    '$1p=' + (parseInt(currentPageMatch[1], 10) + 1)
                );
            } else {
                nextPageUrl += categoryUrl.indexOf('?') > -1 ? '&p=2' : '?p=2';
            }

            return $.get(nextPageUrl).then(
                function(html) {
                    var products = [],
                        regexp = this.options.productLinkRegexp,
                        match;

                    while ((match = regexp.exec(html)) !== null) {
                        products.push(match[1]);
                    }

                    if (!products.length) {
                        return;
                    }

                    var allProducts = categoryInfo.products.concat(products);

                    this._saveCategoryInfo({
                        url: nextPageUrl,
                        products: allProducts,
                    });

                    this._enableFetchedNext(allProducts);
                }.bind(this)
            );
        },

        _enableFetchedNext: function(products) {
            if (!this.options.showNavigation) {
                return;
            }

            var $link = $(this.options.nextLinkSelector);

            if ($link.parent('li').hasClass(this.options.activeListElClass)) {
                return;
            }

            var position = this._findProductPosition(products, window.location.href);

            if (position === -1 || position + 1 >= products.length) {
                return;
            }

            this._enableNext(products[position + 1]);
        },

        _getBackUrl: function(categoryInfo, previousProducts, nextProducts) {
            if (previousProducts.length || nextProducts.length) {
                return categoryInfo.url;
            }
            // Otherwise get the value from breadcrumbs.
            return $(this.options.breadcrumbLinkSelector)
                .last()
                .attr('href');
        },

        _saveCategoryInfo: function(categoryInfo) {
            this._collectedProducts = categoryInfo.products;

            localStorage.setItem(
                this.options.storageKey,
                JSON.stringify(categoryInfo)
            );
        },

        _enableBack: function(url) {
            var selector =
                url.indexOf('catalogsearch') !== -1
                    ? this.options.searchLinkSelector
                    : this.options.categoryLinkSelector;

            this._enableLink($(selector), url);
        },

        _enablePrevious: function(url) {
            this._enableLink($(this.options.prevLinkSelector), url);
        },

        _enableNext: function(url) {
            var $link = $(this.options.nextLinkSelector),
                prefetcher = function() {
                    this._prefetchLink(url);
                }.bind(this);

            this._enableLink($link, url);

            $(window).one('load', prefetcher);

            $link.one('mouseover touchstart', prefetcher);
        },

        _enableLink: function($link, url) {
            $link.attr('href', url).parent('li').addClass(this.options.activeListElClass);
        },

        _watchFragmentNavigation: function() {
            if (!this._collectedProducts.length) {
                return;
            }

            $(window).on(
                'hashchange',
                function() {
                    if (this._isCollectedProductUrl(this._collectedProducts, window.location.href)) {
                        window.location.reload();
                    }
                }.bind(this)
            );
        },

        _isCollectedProductUrl: function(products, url) {
            const currentProductUrl = this._normalizeUrl(url);

            return products.some(
                productUrl => this._normalizeUrl(productUrl) === currentProductUrl
            );
        },

        _prefetchLink: function(url) {
            $.get({ url: url, cache: true }, function() {});
        },

        _makeReady: function() {
            this.element.addClass(this.options.readyClass);
        },
    });

    return $.magesuite.productNavigation;
});
