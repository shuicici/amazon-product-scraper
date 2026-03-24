# Amazon Product Scraper

Extract products, prices, and reviews from Amazon.

## Features

- 🔍 Search products by keyword
- 📦 Get product details and pricing
- ⭐ Extract customer reviews
- 🌍 Support multiple Amazon domains

## Input

```json
{
  "mode": "search",
  "query": "wireless headphones",
  "domain": "com",
  "limit": 20
}
```

## Modes

| Mode | Description | Required |
|------|-------------|----------|
| search | Search results | query |
| product | Product details | asin |
| reviews | Customer reviews | asin |
