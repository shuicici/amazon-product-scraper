import { Dataset, Actor, log } from 'apify';
import { PlaywrightCrawler } from 'crawlee';

interface Input {
    mode: 'search' | 'product' | 'reviews';
    query?: string;
    asin?: string;
    domain?: string;
    limit?: number;
}

async function main() {
    await Actor.init();
    
    const input = await Actor.getInput<Input>();
    
    if (!input || !input.mode) {
        throw new Error('Input is required with mode (search/product/reviews)');
    }
    
    const { mode, query, asin, domain = 'com', limit = 20 } = input;
    
    const baseUrl = `https://www.amazon.${domain}`;
    
    const crawler = new PlaywrightCrawler({
        maxConcurrency: 1,
        maxRequestRetries: 3,
        requestHandlerTimeoutSecs: 120,
        useSessionPool: true,
        preNavigationHooks: [
            async ({ page }) => {
                await page.setViewportSize({ width: 1280, height: 720 });
                await page.addInitScript(() => {
                    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
                });
            }
        ],
        requestHandler: async ({ page }) => {
            await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
            
            const results: any[] = [];
            
            if (mode === 'search') {
                const items = await page.evaluate((currentDomain) => {
                    const products: any[] = [];
                    const cards = document.querySelectorAll('[data-component-type="s-search-results"] .s-result-item');
                    
                    cards.forEach(card => {
                        const titleEl = card.querySelector('h2 a span, .a-text-ellipsis');
                        const priceEl = card.querySelector('.a-price-whole');
                        const ratingEl = card.querySelector('.a-icon-alt');
                        const reviewsEl = card.querySelector('.s-underline-text');
                        const imgEl = card.querySelector('img.s-image');
                        const asinEl = card.getAttribute('data-asin');
                        
                        if (titleEl && asinEl) {
                            products.push({
                                asin: asinEl,
                                title: titleEl.textContent?.trim(),
                                price: priceEl?.textContent?.trim(),
                                rating: ratingEl?.textContent?.trim(),
                                reviews: reviewsEl?.textContent?.trim(),
                                image: imgEl?.getAttribute('src'),
                                url: `https://www.amazon.${currentDomain}/dp/${asinEl}`
                            });
                        }
                    });
                    return products;
                }, domain);
                results.push(...items.slice(0, limit));
            }
            else if (mode === 'product') {
                const product = await page.evaluate(() => {
                    return {
                        title: document.querySelector('#productTitle')?.textContent?.trim(),
                        price: document.querySelector('.a-price .a-offscreen')?.textContent?.trim() || 
                               document.querySelector('#priceblock_ourprice')?.textContent?.trim(),
                        rating: document.querySelector('.a-icon-alt')?.textContent?.trim(),
                        reviews: document.querySelector('#acrCustomerReviewText')?.textContent?.trim(),
                        description: document.querySelector('#productDescription p')?.textContent?.trim(),
                        features: Array.from(document.querySelectorAll('#feature-bullets li')).map(li => li.textContent?.trim()),
                        images: Array.from(document.querySelectorAll('#altImages img')).map(img => img.getAttribute('src'))
                    };
                });
                results.push(product);
            }
            else if (mode === 'reviews') {
                const reviews = await page.evaluate(() => {
                    const items: any[] = [];
                    document.querySelectorAll('.review').forEach(review => {
                        items.push({
                            title: review.querySelector('.a-text-bold span')?.textContent?.trim(),
                            rating: review.querySelector('[data-hook="review-star-rating"] span')?.textContent?.trim(),
                            date: review.querySelector('[data-hook="review-date"]')?.textContent?.trim(),
                            author: review.querySelector('.a-profile-name')?.textContent?.trim(),
                            content: review.querySelector('[data-hook="review-body"] span')?.textContent?.trim(),
                            helpful: review.querySelector('[data-hook="helpful-vote-statement"]')?.textContent?.trim()
                        });
                    });
                    return items;
                });
                results.push(...reviews.slice(0, limit));
            }
            
            await Dataset.pushData({
                mode,
                query: query || asin,
                domain,
                count: results.length,
                results
            });
            
            log.info(`Extracted ${results.length} items`);
        }
    });
    
    let url = '';
    
    switch (mode) {
        case 'search':
            if (!query) throw new Error('Query required for search mode');
            url = `${baseUrl}/s?k=${encodeURIComponent(query)}`;
            break;
        case 'product':
            if (!asin) throw new Error('ASIN required for product mode');
            url = `${baseUrl}/dp/${asin}`;
            break;
        case 'reviews':
            if (!asin) throw new Error('ASIN required for reviews mode');
            url = `${baseUrl}/product-reviews/${asin}`;
            break;
    }
    
    log.info(`Crawling: ${mode} - ${url}`);
    
    await crawler.run([{ url }]);
    
    await Actor.exit();
}

main().catch((error) => {
    console.error('Actor error:', error);
    process.exit(1);
});
