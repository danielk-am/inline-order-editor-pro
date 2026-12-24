/**
 * Alkamy Order Editor Pro for WooCommerce: the order screen.
 *
 * The saved terms picker and the Add discount form. Both lean on Alkamy Order Editor's own script
 * for drawing the Items box and for the line that says what happened.
 */
( function ( $, wp, settings ) {
	'use strict';

	if ( ! settings || ! wp || ! wp.i18n ) {
		return;
	}

	const __ = wp.i18n.__;
	const sprintf = wp.i18n.sprintf;
	const BOX = '#woocommerce-order-items';
	let busy = false;

	if ( settings.canCreateProducts ) {
		document.addEventListener( 'ioefw:suggestions', function ( event ) {
			const detail = event && event.detail ? event.detail : null;
			if ( ! detail || ! Array.isArray( detail.options ) ) {
				return;
			}
			if ( detail.options.some( function ( option ) { return option && 'custom_product' === option.type; } ) ) {
				return;
			}
			const index = detail.options.findIndex( function ( option ) { return option && 'custom' === option.type; } );
			if ( index >= 0 ) {
				detail.options.splice( index + 1, 0, {
					type: 'custom_product',
					label: sprintf(
						/* translators: %s: Typed item name */
						__( 'Add "%s" as a new item and save as a product', 'inline-order-editor-pro' ),
						detail.term || ''
					),
					detail: __( 'Saves a draft product for review.', 'inline-order-editor-pro' ),
				} );
			}
		} );
	}

	function editor() {
		return window.ioefw || {};
	}

	function say( text, type ) {
		if ( editor().notice ) {
			editor().notice( text, type );
		}
		if ( wp.a11y && wp.a11y.speak ) {
			wp.a11y.speak( text, 'error' === type ? 'assertive' : 'polite' );
		}
	}

	function form() {
		return document.querySelector( BOX + ' .ioefwp-discount-form' );
	}

	function field( name ) {
		return document.querySelector( BOX + ' .ioefwp-discount-' + name );
	}

	function setFormBusy( isBusy ) {
		const element = form();
		const applyButton = field( 'apply' );

		busy = isBusy;

		if ( ! element ) {
			return;
		}

		element.setAttribute( 'aria-busy', isBusy ? 'true' : 'false' );
		element.querySelectorAll( 'input, button' ).forEach( function ( control ) {
			control.disabled = isBusy;
		} );

		if ( applyButton ) {
			if ( isBusy ) {
				applyButton.dataset.idleLabel = applyButton.textContent;
				applyButton.textContent = __( 'Applying…', 'inline-order-editor-pro' );
			} else if ( applyButton.dataset.idleLabel ) {
				applyButton.textContent = applyButton.dataset.idleLabel;
			}
		}
	}

	function showForm( show ) {
		const element = form();
		const open = field( 'open' );
		const amount = field( 'amount' );

		if ( ! element || ! open ) {
			return;
		}

		// The form has a line of its own under the totals, so the order's buttons stay where they are.
		( element.closest( '.ioefwp-discount-row' ) || element ).hidden = ! show;
		open.hidden = show;
		open.setAttribute( 'aria-expanded', show ? 'true' : 'false' );

		if ( amount ) {
			amount.removeAttribute( 'aria-invalid' );
		}

		if ( show ) {
			if ( amount ) {
				amount.focus();
			}
		} else {
			open.focus();
		}
	}

	// What the toast says after a discount: what it did to the total, and on an order that does not
	// exist yet, what keeps it.
	function addedText( data ) {
		const state = editor().getState ? editor().getState() : null;
		let text = __( 'Discount added.', 'inline-order-editor-pro' );

		if ( data && data.total && data.totalBefore && data.total !== data.totalBefore ) {
			text = sprintf(
				/* translators: 1: new order total, 2: order total before the discount. */
				__( 'Discount added. The order total is now %1$s. It was %2$s.', 'inline-order-editor-pro' ),
				data.total,
				data.totalBefore
			);
		}

		return state && state.isNew
			? text + ' ' + __( 'Click Create to keep this order.', 'inline-order-editor-pro' )
			: text;
	}

	function applyDiscount() {
		const amount = field( 'amount' );
		const label = field( 'label' );

		if ( busy || ! amount ) {
			return;
		}

		if ( '' === amount.value.trim() ) {
			amount.setAttribute( 'aria-invalid', 'true' );
			say( __( 'Type a discount first, such as 10 or 10%.', 'inline-order-editor-pro' ), 'error' );
			amount.focus();
			return;
		}

		amount.removeAttribute( 'aria-invalid' );

		const body = new URLSearchParams();
		const address = editor().taxAddress ? editor().taxAddress() : {};

		body.append( 'action', 'ioefwp_add_discount' );
		body.append( 'security', settings.nonce );
		body.append( 'order_id', settings.orderId );
		body.append( 'amount', amount.value.trim() );
		body.append( 'label', label ? label.value.trim() : '' );

		Object.keys( address ).forEach( function ( key ) {
			body.append( key, address[ key ] || '' );
		} );

		setFormBusy( true );

		window
			.fetch( settings.ajaxUrl, { method: 'POST', credentials: 'same-origin', body: body } )
			.then( function ( response ) {
				return response.json();
			} )
			.catch( function () {
				return null;
			} )
			.then( function ( response ) {
				const failed = __( 'The discount was not added. Try again.', 'inline-order-editor-pro' );

				setFormBusy( false );

				if ( ! response || ! response.success ) {
					const currentAmount = field( 'amount' );
					if ( currentAmount ) {
						currentAmount.setAttribute( 'aria-invalid', 'true' );
						currentAmount.focus();
					}
					say( ( response && response.data && response.data.message ) || failed, 'error' );
					return;
				}

				if ( editor().draw ) {
					editor().draw( response.data );
					const refreshedOpen = field( 'open' );
					if ( refreshedOpen ) {
						refreshedOpen.focus();
					}
				} else {
					window.location.reload();
				}

				say( addedText( response.data ) );
			} );
	}

	$( document )
		// Saved terms: fill the box after confirming overwrite of existing edits.
		.on( 'change', '.ioefwp-saved-terms-picker', function () {
			const terms = document.getElementById( 'ioefw-order-terms-text' );
			const selectedOption = this.options && this.selectedIndex >= 0 ? this.options[ this.selectedIndex ] : null;
			const selectedLabel = selectedOption ? selectedOption.text : '';
			const nextValue = this.value;

			if ( terms && '' !== nextValue ) {
				const currentValue = terms.value.trim();
				if (
					'' !== currentValue &&
					currentValue !== nextValue.trim() &&
					! window.confirm( __( 'Replace this order’s current terms with the selected saved terms?', 'inline-order-editor-pro' ) )
				) {
					this.selectedIndex = 0;
					return;
				}

				terms.value = nextValue;
				terms.dispatchEvent( new Event( 'input', { bubbles: true } ) );
				terms.focus();
				say(
					sprintf(
						/* translators: %s: saved terms preset name. */
						__( 'Applied saved terms: %s. Update the order to save.', 'inline-order-editor-pro' ),
						selectedLabel
					)
				);
			}

			this.selectedIndex = 0;
		} )

		// Add discount.
		.on( 'click', BOX + ' .ioefwp-discount-open', function () {
			showForm( true );
		} )
		.on( 'click', BOX + ' .ioefwp-discount-cancel', function () {
			if ( ! busy ) {
				showForm( false );
			}
		} )
		.on( 'click', BOX + ' .ioefwp-discount-apply', applyDiscount )
		.on( 'input', BOX + ' .ioefwp-discount-amount', function () {
			this.removeAttribute( 'aria-invalid' );
		} )
		.on( 'keydown', BOX + ' .ioefwp-discount-form', function ( event ) {
			if ( event.isComposing || 229 === event.keyCode ) {
				return;
			}

			if ( 'Escape' === event.key && ! busy ) {
				event.preventDefault();
				showForm( false );
				return;
			}

			if ( 'Enter' === event.key && event.target && 'INPUT' === event.target.tagName ) {
				// Never let Enter reach the order form: it would save the whole order.
				event.preventDefault();
				event.stopPropagation();
				applyDiscount();
			}
		} );
} )( window.jQuery, window.wp, window.ioefwpSettings );
