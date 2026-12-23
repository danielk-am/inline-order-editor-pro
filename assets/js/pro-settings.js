/**
 * Alkamy Order Editor Pro for WooCommerce: the Saved terms rows on WooCommerce > Settings > General.
 */
( function ( wp ) {
	'use strict';

	const __ = wp && wp.i18n && wp.i18n.__ ? wp.i18n.__ : function ( text ) { return text; };

	function nextIndex( rows ) {
		let maxIndex = -1;

		rows.querySelectorAll( 'input[name], textarea[name]' ).forEach( function ( input ) {
			const match = input.name.match( /\[(\d+)\]/ );
			if ( match ) {
				const parsed = parseInt( match[ 1 ], 10 );
				if ( ! Number.isNaN( parsed ) && parsed > maxIndex ) {
					maxIndex = parsed;
				}
			}
		} );

		return maxIndex + 1;
	}

	function announce( field, message ) {
		const status = field.querySelector( '.ioefwp-saved-terms__status' );
		if ( status ) {
			status.textContent = '';
			window.setTimeout( function () {
				status.textContent = message;
			}, 20 );
		}
		if ( wp && wp.a11y && wp.a11y.speak ) {
			wp.a11y.speak( message, 'polite' );
		}
	}

	document.addEventListener( 'click', function ( event ) {
		const target = event.target;

		if ( ! target || ! target.closest ) {
			return;
		}

		const field = target.closest( '.ioefwp-saved-terms' );

		if ( ! field ) {
			return;
		}

		const rows = field.querySelector( '.ioefwp-saved-terms__rows' );

		if ( ! rows ) {
			return;
		}

		if ( target.closest( '.ioefwp-saved-terms__add' ) ) {
			const last = rows.lastElementChild;
			if ( ! last ) {
				return;
			}
			const copy = last.cloneNode( true );
			const index = nextIndex( rows );

			// A fresh, empty row with a unique monotonic index so deletions never cause collisions.
			copy.querySelectorAll( 'input, textarea' ).forEach( function ( input ) {
				input.value = '';
				input.name = input.name.replace( /\[\d+\]/, '[' + index + ']' );
			} );
			rows.appendChild( copy );
			const firstInput = copy.querySelector( 'input' );
			if ( firstInput ) {
				firstInput.focus();
			}
			announce( field, __( 'Added a new saved terms row.', 'inline-order-editor-pro' ) );
		} else if ( target.closest( '.ioefwp-saved-terms__remove' ) ) {
			const row = target.closest( '.ioefwp-saved-terms__row' );
			if ( ! row ) {
				return;
			}

			if ( rows.children.length > 1 ) {
				const fallbackRow = row.previousElementSibling || row.nextElementSibling;
				rows.removeChild( row );
				const nextFocus = ( fallbackRow && fallbackRow.querySelector( 'input' ) ) || field.querySelector( '.ioefwp-saved-terms__add' );
				if ( nextFocus ) {
					nextFocus.focus();
				}
				announce( field, __( 'Removed saved terms row.', 'inline-order-editor-pro' ) );
			} else {
				// Keep one row to type in. Empty rows are not saved.
				row.querySelectorAll( 'input, textarea' ).forEach( function ( input ) {
					input.value = '';
				} );
				const firstInput = row.querySelector( 'input' );
				if ( firstInput ) {
					firstInput.focus();
				}
				announce( field, __( 'Cleared saved terms row.', 'inline-order-editor-pro' ) );
			}
		}
	} );
} )( window.wp );
