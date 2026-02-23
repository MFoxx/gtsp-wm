export const MANUAL_CASE_2 = {
	origin: { x: 10, y: 10, z: 10 },
	products: [
		{
			productId: "product-1",
			positions: [
				{
					positionId: "position-1",
					x: 12,
					y: 8,
					z: 9,
					productId: "product-1",
					quantity: 1,
				},
			],
		},
		{
			productId: "product-2",
			positions: [
				{
					positionId: "position-2",
					x: 14,
					y: 8,
					z: 9,
					productId: "product-2",
					quantity: 1,
				},
			],
		},
		{
			productId: "product-3",
			positions: [
				{
					positionId: "position-3",
					x: 8,
					y: 9,
					z: 10,
					productId: "product-3",
					quantity: 1,
				},
                {
					positionId: "position-4",
					x: 29,
					y: 8,
					z: 9,
					productId: "product-3",
					quantity: 1,
				},
			],
		},
        
	],
    heldKarp: {
        distance: 8.48,
        path: [
            {
                productId: "product-3",
                positionId: "position-3",
            },
            {
                productId: "product-1",
                positionId: "position-1",
            },
            {
                productId: "product-2",
                positionId: "position-2",
            },
        ],
    },
    greedy: {
        distance: 8.48,
        path: [
            {
                productId: "product-3",
                positionId: "position-3",
            },
            {
                productId: "product-1",
                positionId: "position-1",
            },
            {
                productId: "product-2",
                positionId: "position-2",
            },
        ],
    },
    lk:{
        distance: 8.48,
        path: [
            {
                productId: "product-3",
                positionId: "position-3",
            },
            {
                productId: "product-1",
                positionId: "position-1",
            },
            {
                productId: "product-2",
                positionId: "position-2",
            },
        ],
    },

};

export const MANUAL_CASE_1 = {
	origin: { x: 10, y: 10, z: 2 },
	products: [
		{
			productId: "product-1",
			positions: [
				{
					positionId: "position-1",
					x: 12,
					y: 10,
					z: 2,
					productId: "product-1",
					quantity: 1,
				},
				{
					positionId: "position-2",
					x: 7,
					y: 6,
					z: 1,
					productId: "product-1",
					quantity: 1,
				},
			],
		},
		{
			productId: "product-2",
			positions: [
				{
					positionId: "position-3",
					x: 6,
					y: 6,
					z: 1,
					productId: "product-2",
					quantity: 1,
				},
			],
		},
		{
			productId: "product-3",
			positions: [
				{
					positionId: "position-4",
					x: 5,
					y: 6,
					z: 1,
					productId: "product-3",
					quantity: 1,
				},
			],
		},
	],
    heldKarp: {
        distance: 7.1,
        path: [
            {
                productId: "product-1",
                positionId: "position-2",
            },
            {
                productId: "product-2",
                positionId: "position-3",
            },
            {
                productId: "product-3",
                positionId: "position-4",
            },
        ],
    },
    greedy: {
        distance: 10.28,
        path: [
            {
                productId: "product-1",
                positionId: "position-1",
            },
            {
                productId: "product-2",
                positionId: "position-3",
            },
            {
                productId: "product-3",
                positionId: "position-4",
            }
        ]
    },
    lk: {
        distance: 7.1,
        path: [
            {
                productId: "product-1",
                positionId: "position-2",
            },
            {
                productId: "product-2",
                positionId: "position-3",
            },
            {
                productId: "product-3",
                positionId: "position-4",
            },
        ],
    },
};
