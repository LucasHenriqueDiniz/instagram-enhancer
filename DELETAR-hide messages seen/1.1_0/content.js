(function () {
    'use strict';

    const originalOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url) {
        this._method = method;
        this._url = url;
        originalOpen.apply(this, arguments);
    };

    const originalSend = XMLHttpRequest.prototype.send;

    // Using defineProperty to safely override XMLHttpRequest send method
    Object.defineProperty(XMLHttpRequest.prototype, 'send', {
        configurable: true,
        enumerable: true,
        writable: true,
        value: function(body) {
            
            const decoded = new URLSearchParams(body);
            const variables = decoded.get('variables');
            var block = false;

            if (variables) {
                const parsed = JSON.parse(variables);

                if (parsed?.metadata?.ig_thread_igid) {
                    var block = true;
                }
                
            }

            // ig_thread_igid
            if (this._url.includes('graphql') && typeof body === 'string' && block) {
                // console.log('Blocked');
                this.abort(); // Block the request by aborting it
            } else {
                originalSend.apply(this, arguments);
            }
        }
    });

})();
